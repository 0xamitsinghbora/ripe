# ISSUE-0032: Warmup sets pollute Double Progression & trigger false `-7.5%` load trims

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0032` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | Both |
| **Area** | `lib/workout/usePlanRoutines.ts`, `server/src/plans/progressionEngine.ts` |
| **Days** | Days 4–21 (from 2nd completed session onward) |
| **Found** | 2026-12-21 (Live API `POST /v1/workouts/progression` + codebase audit) |

## Summary

The client sends `type === "warmup"` sets into `/v1/workouts/progression`, and the server evaluates every set including warmups when checking rep range completion and fatigue trims.

## Steps to Reproduce

1. `POST /v1/workouts/progression` with `barbell_bench_press` (`8-12` rep range) having two sessions each containing `20 kg × 5` warmup ×2 and `50 kg × 12` working ×2.

## Actual Behavior

- `lib/workout/usePlanRoutines.ts:47-55` maps all sets without filtering out `st.type === "warmup"`.
- Live server returned (`200`, `77ms`):
  - `"action": "trim_load", "nextTargetWeightKg": 47.5, "deltaKg": -2.5`
  - `"reason": "Missed target rep floor or hit RPE 10 across 2 sessions: trim load ~7.5% to restore bar speed."`

## Expected Behavior

Filter out warmup sets (`type !== "warmup"`) on the client before sending and/or pass set type so `progressionEngine.ts` evaluates working sets only.

## User Impact

Users who log warmups and hit the top of their working rep range are told to **decrease** weight instead of progressing.

---
Back to [TRACKER.md](./TRACKER.md)
