# Security & Cost Spec — AutovikUA Firestore Rules

## Data & Cost Invariants
1. Zero `get()` / `exists()` / `existsAfter()` calls inside Firestore Security Rules (0 extra billed reads per rule evaluation).
2. Strict path-bound isolation: `/users/{userId}/...` allows access only when `request.auth != null && request.auth.uid == userId`.
3. Write operations require a verified Google account (`request.auth.token.email_verified == true`).
4. `ownerId`, `id`, and `createdAt` are immutable after creation; `createdAt`, `updatedAt`, and `serverUpdatedAt` must equal `request.time`.
5. Delta sync queries always filter by `where('serverUpdatedAt', '>', lastSyncCursor)` with `orderBy('serverUpdatedAt', 'asc')` and `limit(SYNC_QUERY_LIMIT)`.
6. Deletes are propagated as soft-delete tombstones (`deleted: true` + `serverUpdatedAt: request.time`) so other clients sync removals via delta queries without re-reading full history.
7. Client writes never call a pre-write `getDoc()` check and are guarded by batched sync queue limits (`SYNC_MAX_BATCH_SIZE = 25`, `SYNC_MAX_WRITES_PER_MINUTE = 20`, `SYNC_MAX_UPLOAD_DOCS = 150`).

## Note on Billing Protection
Firebase has no hard automatic spending cap on Blaze plans. Configure **Budget Alerts** in **Google Cloud Billing** immediately for project `gen-lang-client-0732885057`.
