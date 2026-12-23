# Context: Database, Valkey, Object Storage & MMKV

Load this file when modifying schemas, migrations, caching, photo storage, or local client persistence.

## Key Files
- Server DB schema: `server/src/db/schema.ts` (all 17 tables in one file)
- Server DB client & migration runner: `server/src/db/client.ts`, `server/src/db/migrate.ts`, `server/src/db/ephemeral.ts`
- Migrations: `server/drizzle/0000_init.sql` (generated via `npm --prefix server run db:generate`)
- Valkey client: `server/src/services/valkey.ts`
- Lookup cache: `server/src/services/cache.ts` (`coalesceLookup`)
- Photo storage: `server/src/services/photos.ts` (`disk` | `db` | `s3`)
- Client MMKV helper: `lib/storage/mmkv.ts`
- Client repositories: `lib/db/repositories/` (18 repositories + `mealRestore.ts`)

## PostgreSQL / Drizzle Conventions
- Local DB: `npm run db:up` (or `npm run stack:up` for Postgres + Valkey + RustFS S3).
- Tests use disposable per-process ephemeral DBs (`server/src/db/ephemeral.ts`).
- Pool tuning: `DATABASE_POOL_MAX` (default `10`), `DATABASE_PREPARE` (default `true`; set `false` behind PgBouncer transaction pooling).
- **Migrations:**
  - Always edit `server/src/db/schema.ts`, then run `npm --prefix server run db:generate`.
  - Dev: `RUN_MIGRATIONS_ON_BOOT=true`.
  - Prod: `RUN_MIGRATIONS_ON_BOOT=false`; run `node dist/db/migrate.js` as a pre-deploy step before starting replicas.
  - **Destructive migrations** (DROP TABLE/COLUMN, type narrowing, mass DELETE) require **explicit human approval** (`.ai/SECURITY.md`).
- Full 17-table reference: [`docs/architecture/schemas-and-contracts.md`](../architecture/schemas-and-contracts.md).

## Valkey / Redis
- Used for: shared IP rate limits (`rateLimit.ts`), per-user AI tier quotas (`entitlements.ts`), entitlement cache (TTL `300s`), attestation nonces (`attest:nonce:*`), OAuth handoff codes, and hot lookup cache.
- Gracefully falls back to in-memory when `VALKEY_URL` is unset (dev/tests only). Production **must** set `VALKEY_URL` so limits/nonces stay consistent across restarts and replicas.

## Photo Storage (`PHOTO_STORAGE`)
- `s3` (recommended — local RustFS in Docker, **Cloudflare R2** in prod): metadata in `photos`, bytes in bucket under `photos/<uuid>.img`, `7d` lifecycle expiry, presigned PUT uploads via `POST /v1/photos/presign` (`PRESIGN_TTL_SECONDS = 300`, `MAX_PHOTO_BYTES = 12 MB`).
- `disk`: local `DATA_DIR/photos` (single-instance dev only).
- `db`: Postgres `photo_blobs` (`bytea`; avoid in prod to keep backups small).
- `S3_PUBLIC_ENDPOINT` allows internal container endpoint (`http://s3:9000`) while signing public URLs reachable from mobile clients.

## Client MMKV (`lib/storage/mmkv.ts`)
- UI components must **never** import `lib/storage/mmkv.ts` directly — use repositories in `lib/db/repositories/`.
- Use `parseJson` / `readJson` with safe fallbacks for corrupt/missing keys.
- Use `writeOwn` + `subscribeToOthers` when React state mirrors an MMKV key (prevents stale overwrites).
- Signed-in users sync core state (`profile`, `mealLogs`, `workoutLogs`, `bodyweightLogs`, `mealPlan`, `workoutPlan`, `settings`) via `GET/PUT /v1/sync/state`.
