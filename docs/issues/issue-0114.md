# ISSUE-0114: Lazy `semanticVector` index builds synchronously (`355 ms`, `+42 MB`) and scans linearly (`3.23 ms/query`)

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0114` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Users typing misspelled/colloquial foods (`POST /v1/analyze/text`) |
| **Area** | `server/src/food/fdc/semanticVector.ts`, `server/src/services/foods.ts` |
| **Found** | 2026-12-23 (Live HTTP stress test & microbenchmark) |

## Summary

The Tier-2 semantic fallback in `server/src/services/foods.ts:183-209` lazily constructs an in-memory index of `14,987` entries (`india.photoCandidates()` + `store.names`) on the first miss that returns no FDC candidates, blocking the event loop for **`355 ms`** and allocating **`+42 MB` RSS**. Every subsequent miss executes a synchronous linear scan over all `14,987` 64-dim JS `number[]` arrays (`3.23 ms/query`, capping throughput at `~310 QPS/core`).

## Steps to Reproduce

1. Call `createSemanticFoodIndex` across all `14,987` foods and measure build time + memory delta.
2. Execute `50` calls to `semIndex.search("zzqx frobnicated item N", 0.88, 1)`.
3. Hit `POST /v1/analyze/text` with `"zzqx frobnicated wibble N"` (`allowModel: false`, `c=25`, `100` requests).

## Actual Behavior

- Standalone build time: **`355 ms`** synchronous freeze, RSS `290.8 MB → 332.9 MB` (`+42.1 MB`).
- Standalone scan time: **`3.23 ms/query`** (`309.8 max qps/core`).
- Live HTTP wave (`c=25`, `100` requests, triggering lazy build + scans): **`145.1 RPS`**, `p50 86.6 ms`, **`p95 441.3 ms`**, `p99 441.4 ms`, duration `0.69 s` (`0.355s` build + `100 × 0.00323s ≈ 0.68s`).

## Expected Behavior

- No latency spike on the first user miss after deploy/restart.
- Faster per-query dot products with lower GC/memory overhead.

## Suggested Fix

1. Pre-warm the index during server startup (`createServer.ts`) or behind a readiness gate so the first user never eats the `355 ms` pause.
2. Store all embeddings in a single contiguous `Float32Array(N * 64)` instead of `14,987` boxed JS `number[]` arrays (cuts memory drastically and speeds up dot products via CPU cache locality).
3. Cache negative/resolved query strings in Valkey or a small bounded in-memory LRU.

## Impact

Causes a noticeable `~355–440 ms` first-miss stall after every restart/deploy and creates an avoidable synchronous CPU hotspot during high-volume unmatched text queries.

---
Back to [TRACKER.md](./TRACKER.md)
