# 02 — Determinism foundation

Status: ready-for-agent
Blocked by: none
Spec: ../spec.md §D1, §D4 (variant), §D5 (flag only)

## What

- `server/src/plans/engine/random.ts`: pure-TS `hash32` (cyrb53),
  `stableStringify`, `mulberry32`, `weightedPick(rng, items, weights)`, and
  `topK` with name/id tie-breaks.
- `normalizeMealRequest` and `normalizeWorkoutRequest` (defaults, sorted
  allergies, resolved cuisine, derived macros).
- An `EngineDeps = { newId, now }` type, passed into both engines. Production
  uses `randomUUID` and `Date.now`.
- `ENGINE_VERSION` constant. Add the optional `generator` field to
  `DietPlan` and `WorkoutPlan` (`shared/plans.ts`).
- Add `variant?: number` to `MealPlanRequest` and `WorkoutPlanRequest`, and
  to their zod schemas in `app.ts`.
- Env `PLAN_ENGINE: "rules" | "model"`, defaulting to `"model"`. With
  `rules`, the routes use the existing template engines with no model call.
- A test that fails if `Math.random` appears under `server/src/plans/`.

## Done when

- Unit tests for the hash, PRNG and pick functions; the same seed gives the
  same sequence.
- The current template engine run twice with counter deps gives deep-equal
  output.
- Existing tests pass.
