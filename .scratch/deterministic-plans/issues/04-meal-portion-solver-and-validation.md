# 04 — Meal engine: portion solver, day repair, validation

Status: ready-for-agent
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
