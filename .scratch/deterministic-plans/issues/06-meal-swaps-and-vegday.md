# 06 — Meal swaps and vegDay on the v2 engine

Status: ready-for-agent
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
