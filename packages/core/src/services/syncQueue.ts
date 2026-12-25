import { DocumentReference, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';

// Hard cost-protection guardrails for client-side Firestore sync
export const SYNC_QUERY_LIMIT = 50; // max docs read per delta onSnapshot query
export const SYNC_MAX_BATCH_SIZE = 25; // max ops committed in a single writeBatch
export const SYNC_MAX_UPLOAD_DOCS = 150; // hard cap for full workspace upload
export const SYNC_MAX_WRITES_PER_MINUTE = 20; // client circuit breaker
export const SYNC_DEBOUNCE_MS = 1200; // coalesce rapid slider/input changes
export const SYNC_FLUSH_DELAY_MS = 350; // batch burst mutations together

export type QueuedOpKind = 'create' | 'update' | 'soft-delete';

export interface QueuedWriteOp {
  key: string; // doc path used to coalesce duplicate pending writes
  ref: DocumentReference;
  kind: QueuedOpKind;
  data: Record<string, unknown>;
}

export class SyncRateLimitError extends Error {
  constructor(message = 'Досягнуто ліміт записів за хвилину (захист бюджету Firestore).') {
    super(message);
    this.name = 'SyncRateLimitError';
  }
}

export class SyncQueueManager {
  private pending = new Map<string, QueuedWriteOp>();
  private writeTimestamps: number[] = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private flushing = false;
  private paused = false;
  private onLimitHit?: (message: string) => void;
  private onQueueError?: (error: unknown) => void;
  private onFlushState?: (flushing: boolean, pendingCount: number) => void;

  configure(callbacks: {
    onLimitHit?: (message: string) => void;
    onQueueError?: (error: unknown) => void;
    onFlushState?: (flushing: boolean, pendingCount: number) => void;
  }): void {
    this.onLimitHit = callbacks.onLimitHit;
    this.onQueueError = callbacks.onQueueError;
    this.onFlushState = callbacks.onFlushState;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused && this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    } else if (!paused && this.pending.size > 0) {
      this.scheduleFlush();
    }
  }

  isPaused(): boolean {
    return this.paused;
  }

  getPendingCount(): number {
    return this.pending.size;
  }

  getWritesLastMinute(): number {
    this.pruneTimestamps();
    return this.writeTimestamps.length;
  }

  clear(): void {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.pending.clear();
    this.onFlushState?.(false, 0);
  }

  enqueue(op: QueuedWriteOp): void {
    // Coalesce operations targeting the same document path to save writes
    const prev = this.pending.get(op.key);
    if (prev && prev.kind === 'create' && op.kind === 'update') {
      this.pending.set(op.key, {
        ...op,
        kind: 'create',
        data: { ...prev.data, ...op.data },
      });
    } else {
      this.pending.set(op.key, op);
    }

    this.onFlushState?.(this.flushing, this.pending.size);
    if (!this.paused) {
      this.scheduleFlush();
    }
  }

  private pruneTimestamps(): void {
    const cutoff = Date.now() - 60_000;
    this.writeTimestamps = this.writeTimestamps.filter((ts) => ts > cutoff);
  }

  private recordWrites(count: number): void {
    const now = Date.now();
    for (let i = 0; i < count; i += 1) {
      this.writeTimestamps.push(now);
    }
  }

  canConsume(count: number): boolean {
    this.pruneTimestamps();
    return this.writeTimestamps.length + count <= SYNC_MAX_WRITES_PER_MINUTE;
  }

  private scheduleFlush(delay = SYNC_FLUSH_DELAY_MS): void {
    if (this.flushTimer !== null) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, delay);
  }

  async flush(): Promise<void> {
    if (this.paused || this.flushing || this.pending.size === 0) return;

    this.pruneTimestamps();
    const available = Math.max(0, SYNC_MAX_WRITES_PER_MINUTE - this.writeTimestamps.length);
    if (available === 0) {
      this.onLimitHit?.(
        `Пауза черги синхронізації: досягнуто ліміт ${SYNC_MAX_WRITES_PER_MINUTE} записів/хв.`
      );
      this.scheduleFlush(10_000);
      return;
    }

    const batchLimit = Math.min(SYNC_MAX_BATCH_SIZE, available);
    const slice = Array.from(this.pending.entries()).slice(0, batchLimit);
    if (slice.length === 0) return;

    this.flushing = true;
    this.onFlushState?.(true, this.pending.size);

    const batch = writeBatch(db);
    for (const [, op] of slice) {
      if (op.kind === 'create') {
        const cleanData: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(op.data)) {
          if (v !== undefined) cleanData[k] = v;
        }
        batch.set(op.ref, {
          ...cleanData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          serverUpdatedAt: serverTimestamp(),
        });
      } else if (op.kind === 'soft-delete') {
        batch.update(op.ref, {
          deleted: true,
          updatedAt: serverTimestamp(),
          serverUpdatedAt: serverTimestamp(),
        });
      } else {
        const cleanData: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(op.data)) {
          if (v !== undefined) cleanData[k] = v;
        }
        batch.update(op.ref, {
          ...cleanData,
          updatedAt: serverTimestamp(),
          serverUpdatedAt: serverTimestamp(),
        });
      }
    }

    try {
      await batch.commit();
      this.recordWrites(slice.length);
      for (const [key, op] of slice) {
        // Only remove if no newer write replaced this key while committing
        if (this.pending.get(key) === op) {
          this.pending.delete(key);
        }
      }
    } catch (error) {
      // Clear items from queue first to prevent infinite retry loops burning billing
      for (const [key] of slice) {
        this.pending.delete(key);
      }

      if (slice.length > 1) {
        // Attempt each op individually once so a single failing doc doesn't block valid writes
        let succeeded = 0;
        let firstError: { path: string; error: unknown } | null = null;
        for (const [, op] of slice) {
          try {
            const cleanData: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(op.data)) {
              if (v !== undefined) cleanData[k] = v;
            }
            if (op.kind === 'create') {
              await setDoc(op.ref, {
                ...cleanData,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                serverUpdatedAt: serverTimestamp(),
              });
            } else if (op.kind === 'soft-delete') {
              await updateDoc(op.ref, {
                deleted: true,
                updatedAt: serverTimestamp(),
                serverUpdatedAt: serverTimestamp(),
              });
            } else {
              await updateDoc(op.ref, {
                ...cleanData,
                updatedAt: serverTimestamp(),
                serverUpdatedAt: serverTimestamp(),
              });
            }
            succeeded += 1;
          } catch (singleErr) {
            console.error(`Single sync write failed for ${op.ref.path} (${op.kind}):`, singleErr);
            if (!firstError) firstError = { path: op.ref.path, error: singleErr };
          }
        }
        if (succeeded > 0) this.recordWrites(succeeded);
        if (firstError) {
          const msg = firstError.error instanceof Error ? firstError.error.message : String(firstError.error);
          this.onQueueError?.(new Error(JSON.stringify({ path: firstError.path, error: msg })));
        }
      } else {
        const [, onlyOp] = slice[0];
        const msg = error instanceof Error ? error.message : String(error);
        console.error(`Sync write failed for ${onlyOp.ref.path} (${onlyOp.kind}):`, error);
        this.onQueueError?.(new Error(JSON.stringify({ path: onlyOp.ref.path, error: msg })));
      }
    } finally {
      this.flushing = false;
      this.onFlushState?.(false, this.pending.size);
      if (!this.paused && this.pending.size > 0) {
        this.scheduleFlush(1_000);
      }
    }
  }

  async commitChunkedWrites(
    ops: Array<{ ref: DocumentReference; data: Record<string, unknown> }>
  ): Promise<{ committed: number; truncated: boolean }> {
    const truncated = ops.length > SYNC_MAX_UPLOAD_DOCS;
    const capped = ops.slice(0, SYNC_MAX_UPLOAD_DOCS);
    let committed = 0;

    for (let i = 0; i < capped.length; i += SYNC_MAX_BATCH_SIZE) {
      const chunk = capped.slice(i, i + SYNC_MAX_BATCH_SIZE);
      const batch = writeBatch(db);
      for (const op of chunk) {
        const cleanData: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(op.data)) {
          if (v !== undefined) cleanData[k] = v;
        }
        batch.set(op.ref, {
          ...cleanData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          serverUpdatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (err) {
        const shapes = chunk.map((op) => {
          const { ownerId: _o, ...nonPii } = op.data;
          return {
            path: op.ref.path,
            data: nonPii,
          };
        });
        console.error('Batch commit failed for paths:', JSON.stringify(shapes), err);
        throw err;
      }
      committed += chunk.length;
    }

    this.recordWrites(Math.min(committed, SYNC_MAX_WRITES_PER_MINUTE));
    return { committed, truncated };
  }
}

export const syncQueue = new SyncQueueManager();
