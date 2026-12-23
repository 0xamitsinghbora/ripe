# Ripe Issue Tracker

Central tracker for QA and E2E issues. Each issue has its own file (`issue-XXXX.md`).

- **Last updated:** 2026-12-23
- **Open:** 12 (`P0`: 0, `P1`: 5, `P2`: 5, `P3`: 2) · **Deferred:** 0
- **Closed this pass (14):** `ISSUE-0108`, `ISSUE-0109`, `ISSUE-0110`, `ISSUE-0112`, `ISSUE-0115`, `ISSUE-0117`, `ISSUE-0118`, `ISSUE-0121`, `ISSUE-0122`, `ISSUE-0123`, `ISSUE-0124`, `ISSUE-0125`, `ISSUE-0129`, `ISSUE-0130`

## P0

*(None open)*

## P1

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0111](./issue-0111.md) | **P1** | `in_progress` | Signed-in users | Better Auth `cookieCache` (120 s) enabled; Valkey `secondaryStorage` & PgBouncer remain for multi-replica scaling |
| [ISSUE-0113](./issue-0113.md) | **P1** | `open` | Photo users / Ops | High per-worker RSS (`~291–541 MB`) from 49.7 MB recipe JSON and in-memory 12 MB photo uploads |
| [ISSUE-0116](./issue-0116.md) | **P1** | `in_progress` | Meal-plan users | Pool pre-filter + optional trim fixed `quicker` (3 alts, 29.1 ms); `no_cook` lunch still returns 0 alts (Indian DB lacks `<10m` veg side) |
| [ISSUE-0119](./issue-0119.md) | **P1** | `in_progress` | Day 100–1,000+ users | Shared MMKV parsed cache + batched `logCompletedMeal()` landed; monthly sharding / SQLite migration remains |
| [ISSUE-0120](./issue-0120.md) | **P1** | `in_progress` | Signed-in Day 1,000 users | Echo response removed + 10 MB `bodyLimit` added; client dirty-section tracking / delta partitioning remains |

## P2

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0114](./issue-0114.md) | **P2** | `in_progress` | Text-log users | `semanticVector` switched to contiguous `Float32Array`; startup pre-warm still pending |
| [ISSUE-0126](./issue-0126.md) | **P2** | `open` | Day 365–1,000+ users | Unbounded per-day MMKV keys + repeated `getAllKeys()` scans (2,006 keys by Day 1,000) |
| [ISSUE-0127](./issue-0127.md) | **P2** | `open` | Concurrent traffic | Single-core saturation on `/v1/analyze/text` (222 RPS cap, p99 8.35 s) & mixed traffic (p99 11.6 s) |
| [ISSUE-0128](./issue-0128.md) | **P2** | `in_progress` | Day 365–1,000+ users | `useMealDayBuckets` switched off `date-fns` `format()`; `nutrientsPer100g` deduplication (migration) remains |
| [ISSUE-0133](./issue-0133.md) | **P2** | `in_progress` | Skin-concern users | Skin Sense integration (Phase 1 & 2 code complete; pending PR merge & local ADB check) |

## P3

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0131](./issue-0131.md) | **P3** | `in_progress` | Mobile users | `diet.tsx` `loggedToday` memoized + shared MMKV cache; `DietPlanView` card memoization & physical-device `gfxinfo` remain |
| [ISSUE-0132](./issue-0132.md) | **P3** | `open` | Indian veg budget users | 7-day veg + budget meal solver exhausts retries & still misses budget (`plan_quality_miss`); early-exit changed golden matrix |

## Deferred

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |

## Status Legend

- `open` — confirmed, not yet fixed
- `in_progress` — partially fixed / actively being worked on
- `fixed` — merged & verified
- `wontfix` — intentional / deferred
