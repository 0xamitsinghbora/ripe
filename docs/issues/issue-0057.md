# ISSUE-0057: `LogPeriodSheet` Undo deletes edited entries; missing edit, >30d history, & cycle length

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0057` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Female (especially PCOS / irregular / perimenopause users) |
| **Area** | `components/cycle/LogPeriodSheet.tsx`, `app/app/(settings)/cycle.tsx`, `lib/body/cycle.ts` |
| **Days** | Days 1–21 |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

Re-saving a period on the same date and tapping `Undo` permanently deletes the original period entry. Separately, `cycle.tsx` has no tap-to-edit flow, `EXPANDED_DAYS_BACK = 30` blocks logging cycles 31–45 days ago, duration is hardcoded to 5 days, and cycle length stays stuck at 28 days until ≥2 periods are logged.

## Actual Behavior

- `LogPeriodSheet.tsx:35-51` calls `deletePeriod(start)` on Undo instead of restoring the previous entry.
- `cycle.tsx:161-183` offers only delete (trash) on logged rows.
- `LogPeriodSheet.tsx:17-19, 30-31` caps history at 30 days.

## Expected Behavior

Restore the prior period record on Undo, allow tapping rows to edit flow/symptoms/dates/end date, extend `EXPANDED_DAYS_BACK` (e.g., 90 days for PCOS/irregular cycles), and permit entering a usual cycle length.

## User Impact

Accidental Undo erases real period history; irregular/PCOS users cannot initialize their cycle properly.

---
Back to [TRACKER.md](./TRACKER.md)
