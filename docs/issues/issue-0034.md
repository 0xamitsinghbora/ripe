# ISSUE-0034: Isolation lifts treated as primary compounds by fatigue deload trigger

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0034` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | Both |
| **Area** | `lib/workout/usePlanRoutines.ts`, `server/src/plans/progressionEngine.ts` |
| **Days** | Days 7–21 |
| **Found** | 2026-12-21 (Live API + female Day 1 device plan containing `Dumbbell Lateral Raise` & `Tricep Rope Pushdown`) |

## Summary

`usePlanRoutines.ts:68-74` omits `primaryCompound` when serializing `recentSessions`, and `progressionEngine.ts:183` treats `undefined` as `true`, counting stalled isolation exercises toward a systemic deload.

## Steps to Reproduce

1. `POST /v1/workouts/progression` with 3 stalled isolation exercises (`Lateral raise`, `Bicep curl`, `Calf raise`) at `rpe: 9.5` and no `primaryCompound` field.

## Actual Behavior

- Live server returned: `"deloadRecommended": true, "setScale": 0.6, "loadScale": 0.9, "sevenDayAvgRpe": 9.5, "stagnantPrimaryLifts": 3`.
- Confirmed `progressionEngine.ts:156` also checks `mesocycleWeek % 6 >= 5`, which triggers only Week 5 (not Week 6, since `6 % 6 === 0`).

## Expected Behavior

Send `primaryCompound` accurately from `usePlanRoutines.ts`, only default to `false` when unknown, and fix the Week 5–6 modulo check.

## User Impact

Stalling on small isolation lifts (curls, lateral raises, calves) triggers an unnecessary full-plan deload (`-40%` sets, `-10%` load) in Weeks 2–3.

---
Back to [TRACKER.md](./TRACKER.md)
