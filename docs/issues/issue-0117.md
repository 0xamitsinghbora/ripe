# ISSUE-0117: Production Hono `logger()` saturates stdout (86,305 lines) and caps `/health` at 517–1,065 RPS

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0117` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Production operators / high-concurrency traffic |
| **Area** | `server/src/createServer.ts`, `server/src/app.ts` |
| **Found** | 2026-12-23 (Real Docker `ripe-api` stress test) |

## Summary

`server/src/createServer.ts:249` sets `logRequests: env.NODE_ENV !== "test"`, leaving Hono's verbose `<--` / `-->` text `logger()` enabled in production and emitting 2 synchronous stdout lines for every request (including `/health`).

## Actual Behavior

- **`86,305` log lines** written to Docker stdout during the ~5-minute benchmark.
- `GET /health` (cached DB check):
  - `c=10`: `517.1 RPS`, p50 `18.5 ms`, p95 `31.1 ms`
  - `c=100`: `1,043.6 RPS`, p50 `81.8 ms`, p95 `130.4 ms`
  - `c=300`: `1,064.8 RPS`, p50 `202.5 ms`, **p99 `6,160.0 ms`**
- Compare to Docker **Valkey 8** (`80,000 GET/s`, p50 `0.343 ms`) and **PostgreSQL 16** (`62,461 TPS` read-only, avg `0.320 ms`).

## Expected Behavior

- Minimal structured production logging (errors, slow requests, or sampled logs), excluding `/health`.

## Suggested Fix

Disable Hono's `logger()` when `NODE_ENV === "production"` and emit structured JSON logs only for non-2xx responses, slow requests (`>250 ms`), or sampled requests (skipping `/health`).

## Impact

Significant per-request CPU and Docker log-driver I/O overhead, plus huge log storage/ingestion costs at scale.

---
Back to [TRACKER.md](./TRACKER.md)