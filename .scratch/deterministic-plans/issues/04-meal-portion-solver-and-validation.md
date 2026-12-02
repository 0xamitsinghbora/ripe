# 04 — Meal engine: portion solver, day repair, validation

Status: resolved
Blocked by: 03
Spec: ../spec.md §D2 steps 5–7

## What

- Per-role gram bounds table.
- A projected coordinate-descent solver (fixed 50 iterations, fixed order),
  then rounding to 5 g.
- Greedy day repair with ±5 g steps (at most 20).
- An invariant checker that returns a list of violations. Retry the sub-seed
  up to 8 times, keep the best attempt, and log `plan_quality_miss`.
- Remove the 0.8–1.25 global scaling pass.

## Done when

- The full 2,916-case meal matrix test passes every invariant, or the case is
  listed as infeasible with a reason in the test fixture.
- Solver unit tests cover feasible targets, infeasible bounds (it returns the
  closest point) and a single-food meal.
- `planReport` shows a mean kcal error under 2% and a max of 5% or less.

## Comments

2026-12-03 — Done, with deviations:

- The solver sizes the whole day at once: one least-squares group for the day
  (weight 1) and one per meal (weight 0.25, so meals stay near their share).
  Projected coordinate descent, 50 sweeps, sparse rows. Then rounding to 5 g
  and ≤ 20 greedy ±5 g steps. This replaces per-meal solve + day repair.
- Errors are relative and each weight is divided by its tolerance squared.
  Weights: protein 3, carbs 1, fat 1.5, kcal 8; protein is aimed 3% high to stay
  above its floor after rounding. kcal outranks protein on purpose: with kcal 2,
  infeasible-protein days overshot calories by up to 20% (only 83% within ±5%).
- Optional roles may go to 0 g in the solver and are then dropped.
- Retry: up to 8 sub-seeds; if all miss, an improvement pass tries every
  allowed alternative for each protein, carb and fat item (never adding a
  repeat) and keeps the best swap, for up to 3 rounds. Comparison is rule breaks
  first, then misses, then macro error.
- Repeats are judged on the final day: allowed only when every alternative for
  that role is already on the plan.

Matrix result: every case meets the hard rules (diet/allergies, kosher,
portion bounds, repeats, names). 1,893 / 2,916 cases meet every macro limit.
The rest sit in cells whose food list can't support the target. All
vegetarian/vegan/jain/eggetarian cells in Latin American, Mediterranean and
Middle Eastern miss, and their best allowed food is 28-32% protein (Med has one
70% yogurt). These cells are recorded with counts, kinds and `bestProteinPct` in
`server/test/golden/meal-known-misses.json`; the test fails if they change
(`UPDATE_GOLDEN=1` to accept).

`planReport`: mean kcal error 1.7% (target < 2%: met), max 13.4% (target ≤ 5%:
not met; the max is in the data-limited cells). Fixing those needs food data:
high-protein vegetarian staples (tofu, eggs, Greek yogurt, legume pasta) and a
lean fish in the four small cuisine lists.
