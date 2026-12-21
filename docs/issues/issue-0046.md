# ISSUE-0046: `cycleWaterActive` extends TDEE hold to Day 21 & creates conflicting `trendWeight`

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0046` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Female |
| **Area** | `server/src/app.ts`, `server/src/nutrition/checkIn.ts` |
| **Days** | Days 14–21 |
| **Found** | 2026-12-21 (Live API + codebase audit) |

## Summary

Passing `cycleWaterActive: true` creates a truthy `isWaterDay` function even with zero actual water days (extending `minSpanDays` from 14 to 21), and `app.ts:1358` computes the returned `trendWeight` without filtering out water days — causing a `0.41 kg` conflict in the same API response.

## Steps to Reproduce

1. `POST /v1/nutrition/recalibrate` on Day 21 with `+1.8 kg` water-spike weigh-ins marked `isWaterDay: true` on Days 19–21.

## Actual Behavior

- Live API returned in the **exact same JSON payload**:
  - `trendWeight`: **`61.91 kg`** (includes water spike!)
  - `planUpdate.notice.weight`: **`61.5 kg`** (excludes water spike!)
- `app.ts:1344-1347` makes `isWaterDay` truthy whenever `body.cycleWaterActive` is `true`, and `checkIn.ts:513` sets `minSpanDays: CYCLE_SPAN_DAYS` (21).

## Expected Behavior

Only apply `CYCLE_SPAN_DAYS` when water days actually fall inside the window (or clearly explain why check-in waits until Day 21), and pass `isWaterDay` into the top-level `getTrendWeight` call so both numbers match.

## User Impact

Confusing conflicting trend weights during periods and unexplained check-in holds from Day 14 to Day 20.

---
Back to [TRACKER.md](./TRACKER.md)
