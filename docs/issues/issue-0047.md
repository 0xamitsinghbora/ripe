# ISSUE-0047: Coming-back `"usual"` fill breaks weekly report & pollutes adaptive TDEE

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0047` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Both |
| **Area** | `lib/home/applyComingBack.ts`, `lib/progress/weeklyReport.ts`, `lib/nutrition/useCheckIn.ts`, `server/src/app.ts` |
| **Days** | Days 5–21 (after skipping 3+ days) |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

Choosing `"usual"` fill on coming back marks days skipped **and** writes `estimated: true` meals on those same days. Neither `weeklyReport.ts`, `useCheckIn.ts`, nor `/v1/nutrition/recalibrate` excludes `estimated: true`.

## Steps to Reproduce

1. Skip 3+ days in Week 2, return, and select `"Fill with usual meals"`.
2. Open Weekly Report and trigger adaptive check-in.

## Actual Behavior

- `applyComingBack.ts:24-48` calls `addSkippedDays(days)` and inserts `logEstimatedMeal(...)` rows.
- `weeklyReport.ts:71-127` excludes `skippedDays` from `daysElapsed` but counts `estimated: true` meals in `dailyTotals()` → can produce **`daysLogged: 7` out of `daysElapsed: 4`**.
- `useCheckIn.ts:69-77` and `server/src/app.ts:1322-1337` feed estimated calories into TDEE calibration as if they were real intake.
- Bonus edge case (`applyComingBack.ts:38-41`): late-rollover shift workers get breakfast/lunch/snack clamped to the exact same `wakingDayStart + 30m` minute.

## Expected Behavior

Exclude `estimated: true` meals from `daysLogged`, weekly averages, and adaptive TDEE calibration, and preserve slot offsets relative to `wakingDayStart`.

## User Impact

Impossible weekly report math and corrupted TDEE estimates after any 3+ day break.

---
Back to [TRACKER.md](./TRACKER.md)
