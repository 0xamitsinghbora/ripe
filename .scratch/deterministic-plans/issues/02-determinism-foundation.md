# 02 — Determinism foundation

Status: resolved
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

## Comments

2026-12-03 — Meal half done (workout half landed with 07-09).

- `random.ts` gained `pickTopK` (score sort, ties by key, seeded top-3 pick;
  items more than 50 below the best are never picked).
- `normalizeMealRequest` in `engine/mealEngine.ts`; `EngineDeps` in
  `engine/deps.ts`. Production deps (`randomUUID`, `Date.now`) live in
  `mealPlan.ts`, so the engine stays pure for ticket 12.
- `MEAL_ENGINE_VERSION = 1`; `DietPlan.generator` added.
- `MealPlanRequest.variant` (and `mainDiet`, see 06) plus their zod fields.
- `PLAN_ENGINE` env (default `model`), passed to `createApp` as
  `planEngine`. With `rules`, both plan routes skip the model. Route test:
  "with PLAN_ENGINE=rules, plans never call the model".
- The `Math.random` grep test already covered `server/src/plans/`.
