# ISSUE-0051: Milestones & weekly report weight change use raw weigh-ins instead of trend weight

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0051` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Both (especially female users during period/water shifts) |
| **Area** | `lib/progress/milestones.ts`, `lib/progress/weeklyReport.ts` |
| **Days** | Days 7, 14, 21 |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

Both `newMilestone` and `weeklyReport.weightChangeKg` subtract raw single weigh-ins instead of smoothed, water-filtered trend weights.

## Actual Behavior

- `milestones.ts:34-50` sets `startKg: first.kg` (unfiltered, not scoped to `phaseStartedAt`). A `+1.5 kg` Day 1 water/period weigh-in triggers a premature `"5% lost"` milestone in Week 2–3.
- `weeklyReport.ts:90, 121-124` computes `round1(weighIns[last].kg - weighIns[0].kg)` — one salty dinner or period day shows wild swings contradicting trend weight.

## Expected Behavior

Use water-filtered EMA trend weights scoped to `phaseStartedAt` for milestone comparisons and weekly report weight deltas.

## User Impact

False milestone celebrations and alarming weekly report swings that contradict the rest of the app.

---
Back to [TRACKER.md](./TRACKER.md)
