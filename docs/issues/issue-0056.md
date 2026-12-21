# ISSUE-0056: Cycle settings ignored by `usePlateau`, coach period nudge, and `periodDayOf`

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0056` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Female (and users switching to `menopause` or toggling cycle preferences off) |
| **Area** | `lib/progress/usePlateau.ts`, `lib/coach/nudges.ts`, `lib/coach/buildNudges.ts`, `lib/workout/periodDay.ts` |
| **Days** | Days 1–21 |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

Three places read cycle period state without checking the user's actual cycle toggles, `sex`, or `menopauseStage`:

1. `usePlateau.ts:24` calls `isWaterDay(until, cycle.periods, data?.menopauseStage)` without checking `cycle.enabled`, `cycle.hidesWaterDays !== false`, or `sex === "female"`.
2. `nudges.ts:56-62` / `buildNudges.ts:96-104` always tells her `"Train has a lighter session ready"` even when `cycle.offersLighterWorkouts === false`.
3. `periodDayOf` (`periodDay.ts:10-18`) does not check `sex === "female"` or `menopauseStage !== "menopause"`.

## Expected Behavior

Gate all three cleanly on `data?.sex === "female"`, `cycle.enabled`, `menopauseStage !== "menopause"`, and the corresponding per-feature toggle (`hidesWaterDays` / `offersLighterWorkouts`).

## User Impact

Users get contradictory coaching messages, stale plateau attributions, and lighter-workout chips even after explicitly turning those features off or switching to menopause.

---
Back to [TRACKER.md](./TRACKER.md)
