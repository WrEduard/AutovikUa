import {
  Timestamp,
  Unsubscribe,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import { getStorage } from '../lib/platform';
import {
  AppData,
  FuelConfig,
  FuelType,
  RefuelEntry,
  ServiceEntry,
  StationPreset,
  Vehicle,
} from '../types';
import { SYNC_QUERY_LIMIT, syncQueue } from './syncQueue';

export interface UserSettingsDoc {
  activeVehicleId: string;
  activeStationId: string;
  activeFuelForStationBadge: FuelType;
  calcMode: AppData['calcMode'];
  horizon: AppData['horizon'];
  customKm: number;
  costBase: AppData['costBase'];
  sensitivityPct: number;
  includeWarmupInLpg: boolean;
  theme: 'light' | 'dark';
}

export interface SyncCursors {
  vehicles: number;
  stations: number;
  refuels: number;
  services: number;
}

const CURSOR_STORAGE_PREFIX = 'autovikua_sync_cursors_v1:';
const ID_RE = /^[a-zA-Z0-9_-]+$/;
const DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function clamp(n: number, min: number, max: number): number {
  const num = Number.isFinite(n) ? n : min;
  return Math.max(min, Math.min(max, num));
}

function safeId(raw: string, fallback: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return ID_RE.test(cleaned) ? cleaned : fallback;
}

function safeDate(raw: string): string {
  if (DATE_RE.test(raw)) return raw;
  return new Date().toISOString().slice(0, 10);
}

function safeStr(raw: string | undefined, max: number, fallback = ''): string {
  const s = (raw ?? fallback).trim().slice(0, max);
  return s.length > 0 ? s : fallback;
}

export function loadSyncCursors(uid: string): SyncCursors {
  try {
    const raw = getStorage().getItem(`${CURSOR_STORAGE_PREFIX}${uid}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SyncCursors>;
      return {
        vehicles: typeof parsed.vehicles === 'number' && Number.isFinite(parsed.vehicles) ? parsed.vehicles : 0,
        stations: typeof parsed.stations === 'number' && Number.isFinite(parsed.stations) ? parsed.stations : 0,
        refuels: typeof parsed.refuels === 'number' && Number.isFinite(parsed.refuels) ? parsed.refuels : 0,
        services: typeof parsed.services === 'number' && Number.isFinite(parsed.services) ? parsed.services : 0,
      };
    }
  } catch {
    // ignore malformed storage
  }
  return { vehicles: 0, stations: 0, refuels: 0, services: 0 };
}

function saveSyncCursor(uid: string, key: keyof SyncCursors, millis: number): void {
  const current = loadSyncCursors(uid);
  if (millis <= current[key]) return;
  current[key] = millis;
  try {
    getStorage().setItem(`${CURSOR_STORAGE_PREFIX}${uid}`, JSON.stringify(current));
  } catch {
    // ignore storage quota errors
  }
}

export function resetSyncCursors(uid: string): void {
  try {
    getStorage().removeItem(`${CURSOR_STORAGE_PREFIX}${uid}`);
  } catch {
    // ignore
  }
}

function extractServerMillis(raw: Record<string, unknown>): number {
  const ts = raw.serverUpdatedAt;
  if (ts instanceof Timestamp) return ts.toMillis();
  if (ts && typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function sanitizeFuelConfig(fc: Partial<FuelConfig> | undefined, expectedType: FuelType): FuelConfig {
  const defaultLabels: Record<FuelType, { label: string; shortLabel: string }> = {
    lpg: { label: 'Газ LPG', shortLabel: 'Газ' },
    petrol: { label: 'Бензин А-95', shortLabel: 'А-95' },
    diesel: { label: 'Дизель ДП', shortLabel: 'ДП' },
  };
  const fallback = defaultLabels[expectedType];
  return {
    type: expectedType,
    label: safeStr(fc?.label, 40, fallback.label),
    shortLabel: safeStr(fc?.shortLabel, 16, fallback.shortLabel),
    enabled: Boolean(fc?.enabled),
    pumpPrice: clamp(Number(fc?.pumpPrice), 0, 500),
    plannedConsumption: clamp(Number(fc?.plannedConsumption), 0, 100),
    manualActualConsumption: clamp(Number(fc?.manualActualConsumption), 0, 100),
    instantDiscount: clamp(Number(fc?.instantDiscount), 0, 200),
    percentDiscount: clamp(Number(fc?.percentDiscount), 0, 100),
    cashbackPercent: clamp(Number(fc?.cashbackPercent), 0, 100),
    useInstantDiscount: Boolean(fc?.useInstantDiscount),
    usePercentDiscount: Boolean(fc?.usePercentDiscount),
    useCashback: Boolean(fc?.useCashback),
    monthlyLimitLiters: clamp(Number(fc?.monthlyLimitLiters), 0, 10000),
  };
}

function serializeSettings(uid: string, s: UserSettingsDoc) {
  const validFuels: FuelType[] = ['lpg', 'petrol', 'diesel'];
  const validModes: AppData['calcMode'][] = ['theory', 'reality', 'compare'];
  const validHorizons: AppData['horizon'][] = ['100', 'month', 'year', 'custom'];
  const validBases: AppData['costBase'][] = ['fuel', 'fuel_service'];
  return {
    ownerId: uid,
    activeVehicleId: safeId(s.activeVehicleId, 'vehicle-1'),
    activeStationId: safeId(s.activeStationId, 'okko'),
    activeFuelForStationBadge: validFuels.includes(s.activeFuelForStationBadge)
      ? s.activeFuelForStationBadge
      : 'lpg',
    calcMode: validModes.includes(s.calcMode) ? s.calcMode : 'compare',
    horizon: validHorizons.includes(s.horizon) ? s.horizon : '100',
    customKm: clamp(s.customKm, 1, 500000),
    costBase: validBases.includes(s.costBase) ? s.costBase : 'fuel',
    sensitivityPct: clamp(Number.isFinite(s.sensitivityPct) ? s.sensitivityPct : 0, -60, 60),
    includeWarmupInLpg: Boolean(s.includeWarmupInLpg),
    theme: s.theme === 'dark' ? 'dark' : 'light',
  };
}

function serializeVehicle(uid: string, v: Vehicle) {
  const id = safeId(v.id, `veh-${Date.now()}`);
  return {
    id,
    payload: {
      ownerId: uid,
      id,
      name: safeStr(v.name, 120, 'Автомобіль'),
      fuelSystemLabel: safeStr(v.fuelSystemLabel, 40, v.hasLpg ? 'ГБО' : 'А-95'),
      odometer: clamp(Number(v.odometer), 0, 5000000),
      monthlyKm: clamp(Number(v.monthlyKm), 0, 100000),
      hasLpg: Boolean(v.hasLpg),
      lpgInstallCost: clamp(Number(v.lpgInstallCost), 0, 1000000),
      lpgRegistrationCost: clamp(Number(v.lpgRegistrationCost), 0, 500000),
      lpgInstallOdometer: clamp(Number(v.lpgInstallOdometer), 0, 5000000),
      lpgWarmupPetrolPer100: clamp(Number(v.lpgWarmupPetrolPer100), 0, 50),
      lpgMaintenanceSurchargePerKm: clamp(Number(v.lpgMaintenanceSurchargePerKm), 0, 100),
      fuels: {
        lpg: sanitizeFuelConfig(v.fuels?.lpg, 'lpg'),
        petrol: sanitizeFuelConfig(v.fuels?.petrol, 'petrol'),
        diesel: sanitizeFuelConfig(v.fuels?.diesel, 'diesel'),
      },
    },
  };
}

function serializeStation(uid: string, s: StationPreset) {
  const id = safeId(s.id, `st-${Date.now()}`);
  return {
    id,
    payload: {
      ownerId: uid,
      id,
      name: safeStr(s.name, 80, 'АЗС'),
      accentColor: HEX_RE.test(s.accentColor) ? s.accentColor : '#64748B',
      instantDiscount: {
        lpg: clamp(Number(s.instantDiscount?.lpg), 0, 200),
        petrol: clamp(Number(s.instantDiscount?.petrol), 0, 200),
        diesel: clamp(Number(s.instantDiscount?.diesel), 0, 200),
      },
      percentDiscount: clamp(Number(s.percentDiscount), 0, 100),
      cashbackPercent: clamp(Number(s.cashbackPercent), 0, 100),
      monthlyLimitLiters: clamp(Number(s.monthlyLimitLiters), 0, 10000),
      note: (s.note ?? '').trim().slice(0, 300),
    },
  };
}

function serializeRefuel(uid: string, r: RefuelEntry) {
  const id = safeId(r.id, `ref-${Date.now()}`);
  const validFuels: FuelType[] = ['lpg', 'petrol', 'diesel'];
  const payload: Record<string, unknown> = {
    ownerId: uid,
    id,
    vehicleId: safeId(r.vehicleId, 'vehicle-1'),
    fuelType: validFuels.includes(r.fuelType) ? r.fuelType : 'lpg',
    date: safeDate(r.date),
    odometer: clamp(r.odometer, 0, 5000000),
    liters: clamp(r.liters, 0.01, 2000),
    stationName: safeStr(r.stationName, 80, 'АЗС'),
    pumpPrice: clamp(r.pumpPrice, 0.01, 500),
    instantDiscount: clamp(r.instantDiscount, 0, 200),
    percentDiscount: clamp(r.percentDiscount, 0, 100),
    cashbackPercent: clamp(r.cashbackPercent, 0, 100),
    fullTank: Boolean(r.fullTank),
  };
  const trimmedNote = r.note?.trim().slice(0, 500);
  if (trimmedNote) {
    payload.note = trimmedNote;
  }
  return { id, payload };
}

function serializeService(uid: string, s: ServiceEntry) {
  const id = safeId(s.id, `srv-${Date.now()}`);
  const validCats: ServiceEntry['category'][] = ['lpg', 'engine', 'chassis', 'other'];
  const payload: Record<string, unknown> = {
    ownerId: uid,
    id,
    vehicleId: safeId(s.vehicleId, 'vehicle-1'),
    category: validCats.includes(s.category) ? s.category : 'other',
    title: safeStr(s.title, 160, 'ТО'),
    date: safeDate(s.date),
    odometer: clamp(s.odometer, 0, 5000000),
    cost: clamp(s.cost, 0, 5000000),
    isLpgSpecific: Boolean(s.isLpgSpecific),
  };
  if (typeof s.intervalKm === 'number' && Number.isFinite(s.intervalKm)) {
    payload.intervalKm = clamp(s.intervalKm, 0, 500000);
  }
  const trimmedNote = s.note?.trim().slice(0, 500);
  if (trimmedNote) {
    payload.note = trimmedNote;
  }
  return { id, payload };
}

function stripMeta<T>(raw: Record<string, unknown>): T {
  const copy = { ...raw };
  delete copy.ownerId;
  delete copy.createdAt;
  delete copy.updatedAt;
  delete copy.serverUpdatedAt;
  delete copy.deleted;
  return copy as T;
}

async function hasAnyCloudCollectionData(uid: string): Promise<boolean> {
  const cols: Array<keyof SyncCursors> = ['vehicles', 'stations', 'refuels', 'services'];
  const checks = await Promise.all(
    cols.map(async (colName) => {
      try {
        const snap = await getDocs(query(collection(db, 'users', uid, colName), limit(1)));
        return !snap.empty;
      } catch (error) {
        console.error(`Failed checking cloud collection users/${uid}/${colName}:`, error);
        return false;
      }
    })
  );
  return checks.some(Boolean);
}

export async function checkUserCloudInitialized(uid: string): Promise<boolean> {
  const path = `users/${uid}/settings/main`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', 'main'));
    if (snap.exists()) return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
  // Fallback: detect real records even if the settings/main marker doc is missing
  return hasAnyCloudCollectionData(uid);
}

export async function uploadFullWorkspace(
  uid: string,
  data: AppData,
  theme: 'light' | 'dark'
): Promise<{ committed: number; truncated: boolean }> {
  const settingsPayload = serializeSettings(uid, {
    activeVehicleId: data.activeVehicleId,
    activeStationId: data.activeStationId,
    activeFuelForStationBadge: data.activeFuelForStationBadge,
    calcMode: data.calcMode,
    horizon: data.horizon,
    customKm: data.customKm,
    costBase: data.costBase,
    sensitivityPct: data.sensitivityPct,
    includeWarmupInLpg: data.includeWarmupInLpg,
    theme,
  });

  const groups: Array<{
    path: string;
    ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }>;
  }> = [
    {
      path: `users/${uid}/vehicles`,
      ops: data.vehicles.slice(0, 20).map((v) => {
        const { id, payload } = serializeVehicle(uid, v);
        return { ref: doc(db, 'users', uid, 'vehicles', id), data: payload };
      }),
    },
    {
      path: `users/${uid}/stations`,
      ops: data.stations.slice(0, 20).map((s) => {
        const { id, payload } = serializeStation(uid, s);
        return { ref: doc(db, 'users', uid, 'stations', id), data: payload };
      }),
    },
    {
      path: `users/${uid}/refuels`,
      ops: data.refuels.slice(0, 60).map((r) => {
        const { id, payload } = serializeRefuel(uid, r);
        return { ref: doc(db, 'users', uid, 'refuels', id), data: payload };
      }),
    },
    {
      path: `users/${uid}/services`,
      ops: data.services.slice(0, 60).map((srv) => {
        const { id, payload } = serializeService(uid, srv);
        return { ref: doc(db, 'users', uid, 'services', id), data: payload };
      }),
    },
    // Write settings/main last so it only exists after all data collections succeed
    {
      path: `users/${uid}/settings/main`,
      ops: [{ ref: doc(db, 'users', uid, 'settings', 'main'), data: settingsPayload }],
    },
  ];

  let totalCommitted = 0;
  let anyTruncated = false;

  for (const group of groups) {
    if (group.ops.length === 0) continue;
    try {
      const res = await syncQueue.commitChunkedWrites(group.ops);
      totalCommitted += res.committed;
      if (res.truncated) anyTruncated = true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, group.path);
    }
  }

  return { committed: totalCommitted, truncated: anyTruncated };
}

// --- Zero-read queued writes (no pre-write getDoc!) ---

export function queueSaveSettings(
  uid: string,
  settings: UserSettingsDoc,
  _isCreate = false
): void {
  const path = `users/${uid}/settings/main`;
  const payload = serializeSettings(uid, settings);
  syncQueue.enqueue({
    key: path,
    ref: doc(db, 'users', uid, 'settings', 'main'),
    kind: 'create',
    data: payload,
  });
}

export function queueUpsertVehicle(uid: string, vehicle: Vehicle, _isCreate: boolean): void {
  const { id, payload } = serializeVehicle(uid, vehicle);
  const path = `users/${uid}/vehicles/${id}`;
  syncQueue.enqueue({
    key: path,
    ref: doc(db, 'users', uid, 'vehicles', id),
    kind: 'create',
    data: payload,
  });
}

export function queueDeleteVehicle(
  uid: string,
  vehicle: Vehicle,
  relatedRefuels: RefuelEntry[],
  relatedServices: ServiceEntry[]
): void {
  // Idempotent full-doc soft-delete tombstones propagate deletions via delta onSnapshot
  // even if the record had not been uploaded to Firestore yet (zero pre-write reads).
  const veh = serializeVehicle(uid, vehicle);
  syncQueue.enqueue({
    key: `users/${uid}/vehicles/${veh.id}`,
    ref: doc(db, 'users', uid, 'vehicles', veh.id),
    kind: 'create',
    data: { ...veh.payload, deleted: true },
  });
  for (const r of relatedRefuels) {
    const ref = serializeRefuel(uid, r);
    syncQueue.enqueue({
      key: `users/${uid}/refuels/${ref.id}`,
      ref: doc(db, 'users', uid, 'refuels', ref.id),
      kind: 'create',
      data: { ...ref.payload, deleted: true },
    });
  }
  for (const s of relatedServices) {
    const srv = serializeService(uid, s);
    syncQueue.enqueue({
      key: `users/${uid}/services/${srv.id}`,
      ref: doc(db, 'users', uid, 'services', srv.id),
      kind: 'create',
      data: { ...srv.payload, deleted: true },
    });
  }
}

export function queueUpsertStation(uid: string, station: StationPreset, _isCreate: boolean): void {
  const { id, payload } = serializeStation(uid, station);
  const path = `users/${uid}/stations/${id}`;
  syncQueue.enqueue({
    key: path,
    ref: doc(db, 'users', uid, 'stations', id),
    kind: 'create',
    data: payload,
  });
}

export function queueDeleteStation(uid: string, station: StationPreset): void {
  const { id, payload } = serializeStation(uid, station);
  syncQueue.enqueue({
    key: `users/${uid}/stations/${id}`,
    ref: doc(db, 'users', uid, 'stations', id),
    kind: 'create',
    data: { ...payload, deleted: true },
  });
}

export function queueUpsertRefuel(uid: string, entry: RefuelEntry, _isCreate: boolean): void {
  const { id, payload } = serializeRefuel(uid, entry);
  const path = `users/${uid}/refuels/${id}`;
  syncQueue.enqueue({
    key: path,
    ref: doc(db, 'users', uid, 'refuels', id),
    kind: 'create',
    data: payload,
  });
}

export function queueDeleteRefuel(uid: string, entry: RefuelEntry): void {
  const { id, payload } = serializeRefuel(uid, entry);
  syncQueue.enqueue({
    key: `users/${uid}/refuels/${id}`,
    ref: doc(db, 'users', uid, 'refuels', id),
    kind: 'create',
    data: { ...payload, deleted: true },
  });
}

export function queueUpsertService(uid: string, entry: ServiceEntry, _isCreate: boolean): void {
  const { id, payload } = serializeService(uid, entry);
  const path = `users/${uid}/services/${id}`;
  syncQueue.enqueue({
    key: path,
    ref: doc(db, 'users', uid, 'services', id),
    kind: 'create',
    data: payload,
  });
}

export function queueDeleteService(uid: string, entry: ServiceEntry): void {
  const { id, payload } = serializeService(uid, entry);
  syncQueue.enqueue({
    key: `users/${uid}/services/${id}`,
    ref: doc(db, 'users', uid, 'services', id),
    kind: 'create',
    data: { ...payload, deleted: true },
  });
}

// Fallback single-doc settings creation helper (only used when cloud workspace doesn't exist yet)
export async function createSettingsIfMissing(
  uid: string,
  settings: UserSettingsDoc
): Promise<void> {
  const path = `users/${uid}/settings/main`;
  const payload = serializeSettings(uid, settings);
  try {
    await setDoc(doc(db, 'users', uid, 'settings', 'main'), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      serverUpdatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface DeltaBatch<T> {
  upserted: T[];
  deletedIds: string[];
}

export interface RealtimeCallbacks {
  onSettings: (settings: UserSettingsDoc | null) => void;
  onVehiclesDelta: (delta: DeltaBatch<Vehicle>) => void;
  onStationsDelta: (delta: DeltaBatch<StationPreset>) => void;
  onRefuelsDelta: (delta: DeltaBatch<RefuelEntry>) => void;
  onServicesDelta: (delta: DeltaBatch<ServiceEntry>) => void;
  onCollectionEmpty?: (colName: keyof SyncCursors) => void;
  onError: (err: unknown) => void;
}

const MAX_DELTA_PAGES = 4;

function buildDeltaQuery(uid: string, colName: keyof SyncCursors, cursorMillis: number) {
  return query(
    collection(db, 'users', uid, colName),
    where('serverUpdatedAt', '>', Timestamp.fromMillis(Math.max(0, cursorMillis))),
    orderBy('serverUpdatedAt', 'asc'),
    limit(SYNC_QUERY_LIMIT)
  );
}

/**
 * Attaches incremental delta onSnapshot listeners using persisted serverUpdatedAt cursors.
 * Never subscribes to unbounded full collection history: unchanged docs incur 0 reads on reload.
 * Automatically paginates (up to MAX_DELTA_PAGES) when a collection hits SYNC_QUERY_LIMIT.
 */
export function subscribeUserWorkspaceDelta(uid: string, cb: RealtimeCallbacks): () => void {
  const activeUnsubs = new Map<string, Unsubscribe>();
  let disposed = false;
  const cursors = loadSyncCursors(uid);

  const settingsPath = `users/${uid}/settings/main`;
  activeUnsubs.set(
    'settings',
    onSnapshot(
      doc(db, 'users', uid, 'settings', 'main'),
      (snap) => {
        if (disposed) return;
        if (!snap.exists()) {
          cb.onSettings(null);
          return;
        }
        cb.onSettings(stripMeta<UserSettingsDoc>(snap.data() as Record<string, unknown>));
      },
      (error) => {
        if (disposed) return;
        console.error(`Firestore snapshot error (${OperationType.GET} ${settingsPath}):`, error);
        cb.onError(error);
      }
    )
  );

  const attachDelta = <T extends { id: string }>(
    colName: keyof SyncCursors,
    deliver: (delta: DeltaBatch<T>) => void,
    page = 1
  ) => {
    if (disposed) return;
    const prevUnsub = activeUnsubs.get(colName);
    if (prevUnsub) {
      prevUnsub();
      activeUnsubs.delete(colName);
    }

    const path = `users/${uid}/${colName}`;
    const startCursor = cursors[colName];
    const q = buildDeltaQuery(uid, colName, startCursor);
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (disposed) return;
        if (snap.empty) {
          if (startCursor === 0) {
            cb.onCollectionEmpty?.(colName);
          }
          return;
        }
        const upserted: T[] = [];
        const deletedIds: string[] = [];
        let maxMillis = startCursor;

        for (const d of snap.docs) {
          const raw = d.data() as Record<string, unknown>;
          const ms = extractServerMillis(raw);
          if (ms > maxMillis) maxMillis = ms;
          if (raw.deleted === true) {
            deletedIds.push(typeof raw.id === 'string' ? raw.id : d.id);
          } else {
            upserted.push(stripMeta<T>(raw));
          }
        }

        if (maxMillis > startCursor) {
          cursors[colName] = maxMillis;
          saveSyncCursor(uid, colName, maxMillis);
        }

        if (upserted.length > 0 || deletedIds.length > 0) {
          deliver({ upserted, deletedIds });
        }

        // Continue paging if initial/delta batch filled SYNC_QUERY_LIMIT (e.g. >50 refuels)
        if (
          snap.docs.length === SYNC_QUERY_LIMIT &&
          maxMillis > startCursor &&
          page < MAX_DELTA_PAGES
        ) {
          attachDelta<T>(colName, deliver, page + 1);
        }
      },
      (error) => {
        if (disposed) return;
        console.error(`Firestore snapshot error (${OperationType.LIST} ${path}):`, error);
        cb.onError(error);
      }
    );
    activeUnsubs.set(colName, unsub);
  };

  attachDelta<Vehicle>('vehicles', cb.onVehiclesDelta);
  attachDelta<StationPreset>('stations', cb.onStationsDelta);
  attachDelta<RefuelEntry>('refuels', cb.onRefuelsDelta);
  attachDelta<ServiceEntry>('services', cb.onServicesDelta);

  return () => {
    disposed = true;
    for (const u of activeUnsubs.values()) u();
    activeUnsubs.clear();
  };
}
