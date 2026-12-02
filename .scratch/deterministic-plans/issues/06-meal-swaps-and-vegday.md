# 06 — Meal swaps and vegDay on the v2 engine

Status: resolved
Blocked by: 05
Spec: ../spec.md §D2 "Swaps", step 4 (repeatPenalty)

## What

- `suggestMealSwaps` runs the single-slot pipeline with the slot's macro
  targets, the `avoid` set, and `variant` 1…12. Delete `resizeMeal` and the
  fake-day trick.
- The vegDay repeat penalty uses the main day's picks. The client's second
  `vegetarian` request in `lib/mealPlan/generateMealPlan.ts` keeps working
  unchanged.

## Done when

- The swap route test in `server/test/app.test.ts` passes.
- Swaps are deterministic for the same request.
- Each alternative is within ±5% of the original meal's kcal.

## Comments

2026-12-03 — `suggestRulesMealSwaps` runs the single-meal pipeline for the slot
(meal macros as the target, `avoid` = the meal's foods plus `avoidFoods`,
variants 1-12) and keeps alternatives within ±5% kcal. `resizeMeal` and the
fake-day trick are gone. The swap route test now asserts ±5%.

vegDay: the server can't see the main day from a separate request, so
`MealPlanRequest.mainDiet` (optional) was added. The client's vegetarian
request sends `mainDiet: options.dietaryPreference`; the engine rebuilds the
main day (deterministic, ~1 ms) and penalises its foods (−3 same slot, −2
elsewhere). Older clients that don't send it get an unsteered vegetarian day,
as before. Test: across all cuisines the steered day shares fewer foods with
the main day than an unsteered one.
