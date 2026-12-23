# ISSUE-0116: Meal swap filter chips `quicker` and `no_cook` burn 208–277 ms and return 0 alternatives

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0116` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Users tapping meal swap filter chips |
| **Area** | `server/src/plans/engine/mealEngine.ts` |
| **Found** | 2026-12-23 (Real Docker `ripe-api` benchmark) |

## Summary

`POST /v1/plans/meal/swap` runs up to `count * 2 = 6` calls × `PREFERENCE_SWAP_VARIANTS = 40` = up to **240 synchronous solver iterations** when a preference chip is selected. For `quicker` and `no_cook`, it burns **208–277 ms** on Node's main thread and returns **0 alternatives**.

## Actual Behavior

| Preference Chip | Alts Returned | Avg (ms) | Max (ms) |
| --- | ---: | ---: | ---: |
| `cheaper` | 3 | 17.1 | 17.6 |
| `more_protein` | 3 | 69.2 | 196.3 |
| `default` | 3 | 139.4 | 303.6 |
| **`quicker`** | **0** | **208.1** | **276.7** |
| **`no_cook`** | **0** | **216.3** | **257.0** |

## Expected Behavior

- `quicker` and `no_cook` pre-filter eligible foods first and either return valid alternatives or exit early in `<25 ms`.

## Suggested Fix

1. Pre-filter the candidate pool by `handsOn <= budget` / `no_cook` before calling `chooseMeal()` and `sizeMeals()`.
2. Cache `poolFor(catReq)` / `nutrientTargetsFor(catReq)` across retries in `makeMealSwaps()` (`mealEngine.ts:3046-3154`).
3. Early-exit once the eligible pool is exhausted.

## Impact

Broken UX (empty swap results) combined with severe event-loop blocking on an un-rate-limited endpoint.

---
Back to [TRACKER.md](./TRACKER.md)