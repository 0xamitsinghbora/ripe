# ISSUE-0054: Progression dumbbell steps (`+1.5 kg` / `0.5 kg`) mismatch app increments

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0054` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Both (especially female beginners & `lbs` users) |
| **Area** | `server/src/plans/progressionEngine.ts`, `lib/workout/loads.ts` |
| **Days** | Days 4–21 |
| **Found** | 2026-12-21 (Live API + female Day 1 device plan containing `Dumbbell Lateral Raise`) |

## Summary

`progressionEngine.ts:76, 91` steps isolation lifts by `+1.5 kg` rounded to `0.5 kg`, whereas `loads.ts:53-57` steps light dumbbells (`< 10 kg`) by `1 kg` (metric) or `5 lb` (imperial).

## Actual Behavior

- Live API: `dumbbell_lateral_raise` at `2 kg × 15` twice returned **`nextTargetWeightKg: 3.5` (`+75%` jump!)**, which doesn't match `loads.ts` increments or standard home/gym dumbbells.

## Expected Behavior

Pass equipment type & preferred unit into `/v1/workouts/progression` so prescribed jumps match achievable dumbbell/plate steps (and use rep progression before huge relative % jumps on light isolations).

## User Impact

Prescribed targets cannot be matched on real dumbbells or via the app's own `−/+` buttons.

---
Back to [TRACKER.md](./TRACKER.md)
