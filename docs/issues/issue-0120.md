# ISSUE-0120: Day-1,000 full-blob cloud sync (6.38 MB), no `bodyLimit`, and echo response

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0120` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Signed-in long-term users / Postgres ops |
| **Area** | `lib/sync/syncPayload.ts`, `server/src/routes/authAndSync.ts` |
| **Found** | 2026-12-23 (Day-1,000 sync benchmark + real Docker Postgres 16 JSONB test) |

## Summary

`buildDeltaSyncPayload()` (`lib/sync/syncPayload.ts:147-220`) scans all **2,006+ MMKV keys**, parses every blob, and hashes the full 3-year dataset **5 seconds after every edit**. On the server, `PUT /v1/sync/state` (`server/src/routes/authAndSync.ts:527-565`) has **no `bodyLimit`** and runs `.returning()`, echoing the entire **6.38 MB** JSON payload back in the HTTP response.

## Actual Behavior

- **Day-1,000 sync payload:** **`6.38 MB` raw JSON** (`0.28 MB` gzipped).
- **`buildDeltaSyncPayload()` (V8):** Day 1 `0.30 ms` → Day 365 **`34.81 ms`** → Day 1,000 **`106.09 ms`** (~400–800 ms on Hermes).
- **Real Docker Postgres `user_sync_state` (`4.80 MB` `mealLogs` JSONB):**
  - Write (`INSERT ... ON CONFLICT DO UPDATE`): **`727.1 ms` cold**, **`299.5–361.6 ms` warm** per single write.
  - Read (`SELECT meal_logs`): **`101.2–114.8 ms`**.
  - TOAST stored size: `327 KB` compressed; table bloated to **`1,728 kB`** after just 5 writes.

## Expected Behavior

- Minimal incremental delta syncs, bounded request sizes, and tiny `{ schemaVersion, updatedAt }` write responses.

## Suggested Fix

1. Remove full payload echo from `PUT /v1/sync/state` (return only `{ schemaVersion, updatedAt }`).
2. Add `bodyLimit` middleware (and gzip support) to `PUT /v1/sync/state`.
3. Track dirty section flags on repository writes instead of re-reading and hashing all 2,006 keys / 6.38 MB.
4. Long-term: switch to append-only deltas or monthly partitioned sync records.

## Impact

Heavy mobile data usage, client GC stalls after every edit, and severe Postgres JSONB/TOAST/WAL churn at scale.

---
Back to [TRACKER.md](./TRACKER.md)