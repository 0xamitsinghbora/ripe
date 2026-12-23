# ISSUE-0110: Valkey `maxmemory 256mb` + `noeviction` stops all writes when full

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0110` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | All users (multi-replica deployments & growing lookup cache) |
| **Area** | `docker-compose.yml`, `server/src/services/cache.ts`, `server/src/rateLimit.ts`, `server/src/services/entitlements.ts` |
| **Found** | 2026-12-23 (Config & architecture audit) |

## Summary

`docker-compose.yml:24` configures Valkey with `--maxmemory 256mb --maxmemory-policy noeviction`. Because Valkey stores lookup caches (`lookup:*`, 1-hour TTL), entitlement caches (`entitlement:*`), rate limits (`rl:*`), AI quotas, OAuth handoff codes, and `ai_usage:buffer` together, hitting 256 MB causes **every write command to fail** with OOM errors.

## Steps to Reproduce

1. Inspect `docker-compose.yml:24`:
   `command: ["valkey-server", "--appendonly", "yes", "--maxmemory", "256mb", "--maxmemory-policy", "noeviction"]`
2. Fill Valkey with cached barcodes, text decompositions, photo replies, and recipe lookups until used memory reaches `256mb`.
3. Trigger any write (`rl:*` increment, `lookup:*` set, `ai_usage:buffer` rpush, `oauth:handoff:*` set).

## Actual Behavior

Once Valkey reaches 256 MB:
- All writes fail instead of evicting cold cache entries.
- Distributed rate limiters (`server/src/rateLimit.ts:56-59`) silently fall back to per-worker in-memory limits (multiplying limits by replica count).
- Daily quota increments (`server/src/services/entitlements.ts:320-328`) fall back to Postgres writes on every AI call.
- OAuth handoff/link stores (`server/src/routes/authAndSync.ts:135-145`) fall back to per-worker memory, breaking OAuth across replicas.
- `ai_usage:buffer` flushes fall back to direct per-call Postgres inserts.

## Expected Behavior

- Cache eviction must never break auth state, distributed rate limits, or quota accounting.
- Valkey memory sizing and eviction policy should handle cache growth gracefully under production load.

## Suggested Fix

1. Separate ephemeral cache from state (two Valkey DBs/instances): use `allkeys-lru` for `lookup:*` and `entitlement:*` cache keys, and `noeviction` (with proper RAM headroom + alerts) only for rate limits / quotas / OAuth ephemeral codes.
2. Or, on a single instance, raise `maxmemory` significantly (e.g., `1gb+` with monitoring/alerts at 70%) and switch to `volatile-lru` (ensuring every cache key has a TTL and critical keys are sized safely).
3. Monitor `used_memory / maxmemory` and `evicted_keys`.

## Impact

Under growing user/cache volume, hitting 256 MB silently breaks multi-replica consistency (rate limits, OAuth handoffs) and pushes extra write load onto Postgres.

---
Back to [TRACKER.md](./TRACKER.md)
