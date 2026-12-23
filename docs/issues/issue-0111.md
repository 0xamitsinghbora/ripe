# ISSUE-0111: Uncached Better Auth sessions + default `DATABASE_POOL_MAX=10` limit replica scaling

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0111` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | All signed-in users |
| **Area** | `server/src/auth/auth.ts`, `server/src/env.ts`, `server/src/db/client.ts` |
| **Found** | 2026-12-23 (Codebase & config audit; live Postgres test pending Docker startup) |

## Summary

`createAuth` (`server/src/auth/auth.ts:102-112`) configures Better Auth with Postgres (`drizzleAdapter`) and **no session cache** (`cookieCache` or Valkey `secondaryStorage`). Every authenticated `/v1/*` request executes a Postgres lookup for the session and user row, while each API worker holds a default pool of `DATABASE_POOL_MAX=10` connections (`server/src/env.ts:31`).

## Actual Behavior

- Every authenticated request queries Postgres `session` + `user` before entering route handlers.
- With Postgres's default `max_connections=100`, running more than ~8–9 API workers (`9 × 10 = 90` connections, leaving minimal headroom for migrations/admin) exhausts DB connections unless PgBouncer is deployed.
- `server/src/env.ts:33` already supports `DATABASE_PREPARE=false` for PgBouncer transaction pooling, but no PgBouncer service or session cache is configured by default.
- Note: Docker (`com.docker.service`) was stopped during the 2026-12-23 benchmark, so actual DB pool contention latency still needs to be measured against live Postgres 16.

## Expected Behavior

- Authenticated session validation should avoid hitting Postgres on every single request.
- Multi-worker deployments should safely scale connection counts behind a pooler.

## Suggested Fix

1. Enable Better Auth session caching (Valkey `secondaryStorage` or short-TTL signed `cookieCache`, e.g. 60–300 s, invalidated on sign-out / revoke-others).
2. Add PgBouncer in transaction mode (with `DATABASE_PREPARE=false` and tuned `DATABASE_POOL_MAX`) when scaling beyond 2–3 replicas.
3. Re-run the HTTP stress test against live Postgres + Valkey once Docker is running to measure real pool wait times and `PUT /v1/sync/state` JSONB write contention.

## Impact

Increases baseline Postgres read QPS and latency on every authenticated endpoint and caps horizontal scaling at ~8–9 workers on default Postgres settings without a connection pooler.

---
Back to [TRACKER.md](./TRACKER.md)
