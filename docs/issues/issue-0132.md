# ISSUE-0132: 7-day veg + budget meal solver exhausts all retries & still misses budget (`plan_quality_miss`)

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0132` |
| **Status** | `open` |
| **Priority** | **P3** |
| **Persona** | Indian vegetarian users on `budget` tier with allergies |
| **Area** | `server/src/plans/engine/mealEngine.ts`, `server/src/plans/mealPlan.ts` |
| **Found** | 2026-12-23 (Real Docker `ripe-api` 7-day veg+budget+allergy benchmark) |

## Summary

All 6 benchmark runs for a 7-day Indian vegetarian `budget` plan (`1,800 kcal`, `120 g` protein, peanut allergy) exhausted all retry loops (`730–1,536 ms` blocking the event loop) and still logged `plan_quality_miss` violations exceeding the ₹116.7/day budget.

## Actual Behavior

```json
{"event":"plan_quality_miss","kind":"meal","violations":["day costs 133.4, budget 116.7","carbs 254.5 g, target 200 g","fat 36.6 g, target 55 g","day costs 145.3, budget 116.7","protein 102.1 g, target 120 g","day costs 128.5, budget 116.7","day costs 140.3, budget 116.7"]}
```

Every run missed budget (`₹128.4–₹152.7/day`, +10% to +31% over `₹116.7/day`) while burning maximum CPU across 8 retries × 7 days.

## Expected Behavior

- Cheap feasibility/lower-bound check before retrying all 8 attempts, and budget-tier vegetarian plans that either meet budget or surface the tradeoff cleanly.

## Suggested Fix

1. Add a pre-solve cost/protein lower-bound check and fail fast to the best feasible candidate instead of burning 56+ full solves.
2. Tune Indian vegetarian budget-tier protein staples / cost thresholds.

## Impact

Worst-case event-loop freeze on realistic Indian user profiles with suboptimal plan budget adherence.

---
Back to [TRACKER.md](./TRACKER.md)