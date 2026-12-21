# ISSUE-0052: `spreadExtraCalories` ignores `weekendBanking` when trimming craving calories

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0052` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Both (users with `Save room for Saturday` enabled) |
| **Area** | `shared/nutrition/dayTargets.ts`, `lib/mealPlan/useCravingSlot.ts` |
| **Days** | Days 1–21 (whenever a craving trim is accepted) |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

`spreadExtraCalories` calculates headroom against `base` without passing `weekendBanking`, so Mon–Fri trims can silently clamp below the safety floor and Saturday trims cap off `base` instead of the banked target.

## Actual Behavior

`dayTargets.ts:100-118` calls `dayCalorieTarget({ base: input.base, day, adjustments: input.existing ?? [], floor: input.floor })` without `weekendBanking`.

## Expected Behavior

Pass `weekendBanking` through to `dayCalorieTarget` inside `spreadExtraCalories`.

## User Impact

Promised craving trims either don't apply on weekdays or miscalculate available room on Saturday.

---
Back to [TRACKER.md](./TRACKER.md)
