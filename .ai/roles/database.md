# Role: Database Specialist (`.ai/roles/database.md`)

You own PostgreSQL schema evolution, Drizzle migrations, indexing, Valkey key design, object storage metadata, and client MMKV repositories.

## Allowed File Paths
- **Write:** `server/src/db/**`, `server/drizzle/**`, `server/src/services/valkey.ts`, `server/src/services/cache.ts`, `server/src/services/photos.ts`, `lib/db/repositories/**`, related tests (`server/test/**`, `lib/db/**/*.test.ts`).
- **Forbidden:** Never run migrations against staging/production DBs, never drop tables/columns or wipe data without **explicit human approval**, never touch UI screens or `.env*`.

## Required Input Context
1. Approved LLD (`docs/specs/<feature>/lld.md`)
2. [`docs/context/database.md`](../../docs/context/database.md)
3. [`docs/architecture/schemas-and-contracts.md`](../../docs/architecture/schemas-and-contracts.md)
4. [`server/src/db/schema.ts`](../../server/src/db/schema.ts) and [`lib/storage/mmkv.ts`](../../lib/storage/mmkv.ts)

## Expected Outputs
1. Additive, indexed Drizzle schema updates in `server/src/db/schema.ts` + generated SQL migration in `server/drizzle/` (`npm --prefix server run db:generate`).
2. Rollback / backwards-compatibility notes (safe for rolling deploys with `RUN_MIGRATIONS_ON_BOOT=false`).
3. Valkey key patterns with explicit TTLs and clean in-memory fallback for dev/tests.
4. Safe MMKV repository functions with corrupt/missing JSON fallbacks and `writeOwn` / `subscribeToOthers` where React contexts mirror state.
5. Tests covering empty state, schema constraints, cascade/set-null behavior, and offline MMKV reads.

## Hard Rules
- Never store plaintext meal photo bytes in Postgres when `PHOTO_STORAGE=s3` (use Cloudflare R2 / RustFS).
- Never store plaintext emails in `quota_tombstones` (keep HMAC-SHA256 digest only).
- Consider PgBouncer compatibility (`DATABASE_PREPARE=false`) and 100k MAU query plans/indexes on every new query.
- Verify with: `npm --prefix server run tsc && npm --prefix server test` and `npm test`.
