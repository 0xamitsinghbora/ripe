# ISSUE-0033: Bodyweight exercises prescribed `+2.5 kg` / `+1.5 kg` after 2 sessions at top reps

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0033` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | Both (hits female beginners disproportionately) |
| **Area** | `server/src/plans/progressionEngine.ts`, `lib/workout/dayRoutine.ts`, `components/workout/live/CurrentSet.tsx` |
| **Days** | Days 4–21 |
| **Found** | 2026-12-21 (Live API + female Day 1 device plan containing `Bodyweight Squat`) |

## Summary

`evaluateDoubleProgression` treats `latestWeight = 0` like a weighted exercise and prescribes `+2.5 kg` (compound) or `+1.5 kg` (isolation) after 2 sessions hitting max reps without RPE entered.

## Steps to Reproduce

1. `POST /v1/workouts/progression` for `push_up_bodyweight` with two sessions of `0 kg × 12` (no RPE).

## Actual Behavior

- Live server returned: `"action": "increase_weight", "nextTargetWeightKg": 2.5, "deltaKg": 2.5`.
- `dayRoutine.ts:39-41` applies any `nextTargetWeightKg > 0` directly, which triggers `CurrentSet.tsx:32` (`set.weight > 0`) to force open the weight input on a bodyweight exercise.
- Confirmed on female Day 1 live workout plan (`Full Body A` starts with `Bodyweight Squat 4 × 10–12`).

## Expected Behavior

For bodyweight movements (`latestWeight === 0` or bodyweight flag), progress via reps, tempo, sets, or harder variation rather than adding external kg automatically.

## User Impact

Beginners doing push-ups or bodyweight squats are unexpectedly told to add `2.5 kg` after 2 sessions.

---
Back to [TRACKER.md](./TRACKER.md)
