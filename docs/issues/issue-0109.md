# ISSUE-0109: Synchronous `generateMealPlan` freezes the Node event loop (up to 7 s at c=25)

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0109` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | All users (especially bursts during onboarding or weekly plan refresh) |
| **Area** | `server/src/app.ts`, `server/src/plans/mealPlan.ts`, `server/src/plans/engine/mealEngine.ts` |
| **Found** | 2026-12-23 (Live HTTP stress test on single Node v26.15.0 worker) |

## Summary

`POST /v1/plans/meal` (`server/src/app.ts:1051-1055`) runs `generateMealPlan` synchronously on Node's single main thread. Under modest concurrency, it saturates the CPU and blocks *all* routes — including `/health`, auth, and photo uploads — for seconds.

## Steps to Reproduce

1. Run the Hono server (`server/src/app.ts`) with real FDC + India foods + recipe library loaded.
2. Benchmark single calls of `generateMealPlan` (`vegetarian`, `indian`, `4` meals/day, `2,200 kcal`, `days: 1` and `days: 7`).
3. Send HTTP bursts:
   - `500` requests to `POST /v1/plans/meal` (`days: 1`, `c=50`)
   - `200` requests to `POST /v1/plans/meal` (`days: 7`, `c=25`)

## Actual Behavior

Single-call synchronous CPU time:
- **1-day meal plan:** `avg 82.3 ms` (`min 47.0 ms`, `max 154.0 ms`) — real Docker `ripe-api`: **`avg 69.82 ms`, p95 `134.74 ms` (`14.3 RPS`)**
- **7-day meal plan (non-veg):** `avg 266.3 ms` (`min 187.5 ms`, `max 473.7 ms`) — real Docker `ripe-api`: **`avg 392.81 ms`, p95 `567.78 ms` (`2.5 RPS`)**
- **7-day meal plan (veg + budget + peanut allergy, real Docker):** **`736.4–1,536.2 ms` (`avg 1,081.1 ms`, `<1 RPS`)**; real Android client waited **`757 ms`** on a single call.
- **`POST /v1/plans/meal/swap` (NO rate limit, real Docker):** **`avg 90.51 ms`**, p95 `98.62 ms` (`11.0 RPS` max); `c=100` produced **27/189 timeouts (`14.3%` failure rate at 15 s)**.

Live HTTP stress test results:
- **1-day (`c=50`, 500 reqs):** `24.8 RPS` · `p50 2,107.7 ms` · `p95 2,424.7 ms` · `p99 3,863.3 ms` · `max 4,372.8 ms` · **event-loop max lag `2,275.4 ms`**
- **7-day (`c=25`, 200 reqs):** **`3.5 RPS`** · `p50 7,603.4 ms` · `p95 8,110.3 ms` · `p99 14,471.0 ms` · `max 14,472.1 ms` · **event-loop max lag `6,991.9 ms`**
- **Head-of-line blocking probe (real Docker):** While saturating `POST /v1/plans/meal/swap` at `c=30`, `GET /health` spiked from **`3.2 ms` → `p50 1,887.7 ms`, `max 8,729.2 ms`** (exceeds Docker's `5s` `HEALTHCHECK` timeout!).
- **Rate-limit rejection storm (real Docker + Valkey):** In a `c=50`, `n=100` burst on `/v1/plans/meal`, **88 HTTP `429` rejections waited `avg 368.5 ms`, `p95 780.6 ms`, `max 788.7 ms`** behind 12 synchronous solves.

Docker's healthcheck timeout is `5s` (`docker-compose.yml:133`, `server/Dockerfile:37`), so sustained 7-day or `/swap` bursts can trigger false unhealthy status and container restart loops.

## Expected Behavior

- Heavy CPU-bound meal plan solving should not block HTTP request handling or `/health` checks.
- Target `< 100 ms` event-loop lag even under concurrent 7-day plan generation bursts.

## Suggested Fix

1. Offload `generateMealPlan` (especially `days === 7`) to a bounded `worker_threads` pool (e.g., Piscina or a minimal fixed pool).
2. Profile and optimize hot loops inside `shared/planning` / `server/src/plans/engine/mealEngine.ts`.
3. Cache deterministic `(request fingerprint + variant)` results in Valkey for common parameter combinations.
4. Prefer local on-device execution when the app already has the deterministic engine available, avoiding unnecessary server recomputes.

## Impact

Just ~10–25 concurrent users generating 7-day meal plans simultaneously can stall the entire API worker for ~7 seconds, degrading every unrelated endpoint and risking healthcheck restarts.

---
Back to [TRACKER.md](./TRACKER.md)
