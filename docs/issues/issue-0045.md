# ISSUE-0045: `"Lock in your goal date"` fires Day 3 while cold start holds until Day 14 (21 w/ PCOS)

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0045` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Both (21-day wait for PCOS, prediabetes, hypothyroidism) |
| **Area** | `lib/notifications/planner.ts`, `server/src/nutrition/checkIn.ts` |
| **Days** | Days 3–13 (and Days 14–20 for lifestyle conditions) |
| **Found** | 2026-12-21 (Live API PCOS Day 14 + codebase audit) |

## Summary

On Day 3, a notification promises weigh-ins will lock in a real goal date, yet server cold start blocks `getPlanUpdate` until Day 14 (or Day 21 for PCOS/prediabetes/hypothyroidism).

## Steps to Reproduce

1. Schedule notifications (`CALIBRATION_DAYS = 2` in `planner.ts:313, 612-622`).
2. Log daily weigh-ins for Days 1–14 and call `POST /v1/nutrition/recalibrate`.

## Actual Behavior

- Day 3 notification copy: `"Lock in your goal date — Weigh in today. A few weigh-ins turn your estimate into a real date."`
- Live API PCOS Day 14 returned **no `planUpdate`** (only `adaptationUpdate.week: 3`).

## Expected Behavior

Align notification timing and copy with actual cold-start duration (`14` days standard, `21` days with lifestyle conditions) or clearly explain that early weigh-ins build the baseline for Week 2/3.

## User Impact

Users weigh in diligently on Days 3–7 expecting their goal date to calibrate and see nothing happen for 11–18 more days.

---
Back to [TRACKER.md](./TRACKER.md)
