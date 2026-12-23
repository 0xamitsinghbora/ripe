# Ripe Issue Tracker

Central tracker for QA and E2E issues. Each issue has its own file (`issue-XXXX.md`).

- **Last updated:** 2026-12-23
- **Open:** 10 (`P0`: 0, `P1`: 5, `P2`: 3, `P3`: 2) · **Deferred:** 0
- **Closed this pass (16):** `ISSUE-0108`, `ISSUE-0109`, `ISSUE-0110`, `ISSUE-0112`, `ISSUE-0114`, `ISSUE-0115`, `ISSUE-0117`, `ISSUE-0118`, `ISSUE-0121`, `ISSUE-0122`, `ISSUE-0123`, `ISSUE-0124`, `ISSUE-0125`, `ISSUE-0129`, `ISSUE-0130`, `ISSUE-0133`

## P0

*(None open)*

## P1

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0111](./issue-0111.md) | **P1** | `in_progress` | Signed-in users | Better Auth `cookieCache` (120 s) + Valkey `secondaryStorage` landed; PgBouncer remains for >8–9 workers |
| [ISSUE-0113](./issue-0113.md) | **P1** | `in_progress` | Photo users / Ops | Upload concurrency bulkhead (`MAX_CONCURRENT_UPLOADS = 8`) landed; recipe JSON RSS / client photo resize remains |
| [ISSUE-0116](./issue-0116.md) | **P1** | `in_progress` | Meal-plan users | `quicker` fixed (3 alts, 29.1 ms); `no_cook` capped to 16 attempts (82.1 ms) but lunch still returns 0 (missing `<10m` Indian veg side) |
| [ISSUE-0119](./issue-0119.md) | **P1** | `in_progress` | Day 100–1,000+ users | Shared MMKV cache + batched `logCompletedMeal()` landed; monthly sharding / SQLite migration remains |
| [ISSUE-0120](./issue-0120.md) | **P1** | `in_progress` | Signed-in Day 1,000 users | Echo removed + 10 MB `bodyLimit` + raw-string fast-path memo landed; delta-partitioned sync schema remains |

## P2

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0126](./issue-0126.md) | **P2** | `in_progress` | Day 365–1,000+ users | Merged dual `getAllKeys()` scan into 1 pass + raw hash memo; monthly MMKV key bucketing migration remains |
| [ISSUE-0127](./issue-0127.md) | **P2** | `in_progress` | Concurrent traffic | 512-entry LRU hot cache for plain deterministic `analyze/text` (`11.8 ms` → `6.6 ms`); multi-replica clustering remains |
| [ISSUE-0128](./issue-0128.md) | **P2** | `in_progress` | Day 365–1,000+ users | `useMealDayBuckets` off `date-fns` `format()`; `nutrientsPer100g` deduplication migration remains |

## P3

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0131](./issue-0131.md) | **P3** | `in_progress` | Mobile users | `diet.tsx` `loggedToday` + `DietMealRow` `React.memo` + `DietPlanView` `useMemo` landed; physical-device `gfxinfo` remains |
| [ISSUE-0132](./issue-0132.md) | **P3** | `open` | Indian veg budget users | Early-exit reverted to preserve `mealEngine.test.ts` golden matrix; needs intentional golden-matrix review & veg budget staple tuning |

## Deferred

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |

## Status Legend

- `open` — confirmed, not yet fixed
- `in_progress` — partially fixed / actively being worked on
- `fixed` — merged & verified
- `wontfix` — intentional / deferred
