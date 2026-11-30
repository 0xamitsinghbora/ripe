# 07 — Workout engine: exercise library

Status: ready-for-agent
Blocked by: 02
Spec: ../spec.md §D3 "Exercise library"

## What

- Write `server/src/plans/engine/exerciseLibrary.ts` with 60–80
  `LibraryExercise` entries, seeded from the preset arrays in
  `workoutPlan.ts` and from `lib/workout/workoutCatalog.ts`. Reuse catalog
  ids where they exist.
- At least one bodyweight option per pattern.

## Done when

- Data tests:
  - ids are unique;
  - every pattern has a bodyweight entry;
  - every catalog id referenced exists in `EXERCISE_CATALOG`;
  - every entry has a cue.
