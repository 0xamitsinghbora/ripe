# ISSUE-0038: Double-counted `"eaten"` plan meals & Undo never reverts food memory

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0038` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | Both |
| **Area** | `lib/db/repositories/planLogRepository.ts`, `components/mealPlan/eatPlanMeal.ts`, `lib/food/foodMemory.ts` |
| **Days** | Days 1–21 (impacts regeneration on Day 8 & Day 15) |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

Tapping "I ate this" records `rememberPlanMealOutcome(..., "eaten")` **twice** (adding `+0.4` instead of `+0.2`, hitting the `+1.0` cap in 3 meals), and `clearPlanMeal` (Undo) never reverts it.

## Steps to Reproduce

1. Tap "I ate this" on any planned meal (calls `eatPlanMealWithFeedback` → `markPlanMealEaten`).
2. Tap `Undo` on the confirmation toast.

## Actual Behavior

- `planLogRepository.ts:35` calls `rememberPlanMealOutcome(meal.foods.map((f) => f.name), "eaten")`.
- `eatPlanMeal.ts:11-16` calls `rememberPlanMealOutcome(..., "eaten", [...flavors, ...textures])` a second time.
- `clearPlanMeal` (`planLogRepository.ts:40-46`) deletes the log entry without reverting `foodMemory.preferences` or `exposures`.
- In `mealEngine.ts`, `SCORE_WEIGHTS.preference = 12` (`+4.8` per single tap) vs `RECENCY_MAX_PENALTY = 1.6`, overwhelming the 21-day recency cooldown on meal-level/food-level scoring.

## Expected Behavior

Call `rememberPlanMealOutcome` exactly once per eaten meal, and revert preference/exposure deltas when Undo (`clearPlanMeal`) is tapped.

## User Impact

Food memory learns at 2× speed and permanently locks in accidentally tapped-and-undone dishes.

---
Back to [TRACKER.md](./TRACKER.md)
