# 09 — Workout engine: prescription, volume, time budget, validation

Status: resolved
Blocked by: 08
Spec: ../spec.md §D3 "Prescription", "Volume control", "Session-time budget", "Validation"

## What

- The prescription table. `goal` (`fat_loss`, `endurance`) overrides
  `focus`; today `goal` is ignored.
- Weekly set targets by `fitnessLevel`, which is also ignored today. Add or
  remove sets, isolation first.
- Session time estimate and trimming against `sessionMinutes` (default 50).
- An invariant checker plus sub-seed retry (at most 8).
- Optionally add the `exerciseId?` field to `WorkoutExercise`.

## Done when

- The 252-case workout matrix passes every invariant.
- A beginner plan has fewer weekly sets than an advanced one for the same
  split.

## Comments

2026-11-30 — Done together with 07 and 08 (workout half of 02 too) in
`server/src/plans/engine/` (`random.ts`, `exerciseLibrary.ts`,
`workoutEngine.ts`), tests in `server/test/workoutEngine.test.ts`. The engine
replaced the preset splits as the fallback in `workoutPlan.ts` (model is still
tried first; no `PLAN_ENGINE` flag yet). Deviations from the spec, all forced by
session time:

- 3-day intermediate/advanced split is upper / lower / full body, not PPL
  (PPL trains each muscle once, breaking the 2x/week invariant).
- The level's volume floor (min − 2) only fails validation when a set could
  still have been added within the session time; a hard floor of 2 sets per
  required session always applies. Advanced targets don't fit 3×50 min.
- Over max + 2 is tolerated (up to max + 5) when no set can come off without
  starving another muscle; glutes ride along on every lunge and hinge.
- `weeklyWorkouts: "6+"` maps to 6 days on server and client (was 5).
- Default equipment is barbell, dumbbell, machine, cable, bodyweight;
  kettlebell and band only when requested.
