# ISSUE-0055: Lighter period workout strips all progressive overload targets

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0055` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Female |
| **Area** | `lib/workout/useRoutineById.ts` |
| **Days** | Period Days 1–3 after progression begins (Days 8–21+) |
| **Found** | 2026-12-21 (Live device opened `Full Body A (lighter)` + codebase audit) |

## Summary

`useRoutineById.ts:29-31` builds the gentler period workout (`gentlerSession`) by calling `dayRoutine(...)` without passing `progressionTargets` or deload scaling.

## Actual Behavior

Tapping `"Lighter session today?"` resets every lift to blank/unprogressed weights and reps instead of preserving her earned working loads/reps from Weeks 1–3.

## Expected Behavior

Pass `progressionTargets` (and deload set scaling if active) into `dayRoutine` when constructing the gentler period session.

## User Impact

Women choosing the lighter period session lose their progression cues mid-cycle.

---
Back to [TRACKER.md](./TRACKER.md)
