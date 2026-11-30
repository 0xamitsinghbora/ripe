# 03 — Meal engine: candidate filtering and scoring

Status: ready-for-agent
Blocked by: 02
Spec: ../spec.md §D2 steps 2–4

## What

- Add the `MealArchetype` type, and convert each existing slot spec in
  `getMealSlotsForCulinary` into one archetype per cuisine, `mealType` and
  meal count. Keep the same categories and fractions, so output stays close
  to v1.
- Role pools come from `isFoodAllowed` plus a category check. Never fall back
  to "all foods": an empty optional role is dropped, and an empty required
  role skips to the next archetype.
- Kosher meat and dairy separation, applied while filtering, not as a repair
  afterwards.
- Scoring with `budgetFit` (all three tiers), `goalFit`, `repeatPenalty` and
  `avoid`. Weights live in one exported constant.
- A seeded top-3 weighted pick.

## Done when

- Unit tests:
  - a kosher meal never contains both meat and dairy;
  - an empty category never pulls a food from another category;
  - the budget tier changes picks for `moderate` and `premium`.
- Portions may still use the v1 sizing until ticket 04 lands.
