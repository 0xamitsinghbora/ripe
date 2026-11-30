# 09 — Workout engine: prescription, volume, time budget, validation

Status: ready-for-agent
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
