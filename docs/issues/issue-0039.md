# ISSUE-0039: `PlateauCards` bypasses safety calorie floors & permanently overwrites targets

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0039` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | Both (especially tall/active users, teens < 18, pregnant/breastfeeding women, PCOS/lifestyle users) |
| **Area** | `components/progress/PlateauCards.tsx`, `lib/progress/usePlateau.ts` |
| **Days** | Days 10–21 (fires during Day 14/21 cold start) |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

`usePlateau` fires starting at Day 10 with no cold-start, maternity, `goalReachedAt`, or `isWaterDay` filtering, and `PlateauCards` uses raw `calorieFloor(data.sex)` instead of `dayFloor`/BMR/teen floors before permanently overwriting `profile.targets`.

## Steps to Reproduce

1. Reach Day 10+ with steady or water-shifted weigh-ins.
2. Tap "Eat 100 kcal less" on the plateau card.
3. Wait >14 days: `usePlateauTrim` returns `undefined`.

## Actual Behavior

- `usePlateau.ts:14-27` omits `phaseStartedAt`, `goalReachedAt`, `maternityOf(data)`, and `isWaterDay` filtering.
- `PlateauCards.tsx:44` uses `calorieFloor(data.sex)` (1600 M / 1200 F) rather than `dayFloor` / BMR / `<18` (`1.15 × BMR`) enforced in `shared/nutrition/computeCalorieTarget.ts:65-68`.
- `setTargets(withCalories(targets, to))` permanently modifies `profile.targets`, and after 14 days the restore option disappears.

## Expected Behavior

Gate plateau detection on cold start, maternity, goal completion, and non-water weigh-ins; enforce full safety floors; and preserve restore/reversion cleanly.

## User Impact

Users can receive premature plateau alarms (including false positives from period water weight), unsafe calorie cuts below BMR/teen floors, and permanent target reductions.

---
Back to [TRACKER.md](./TRACKER.md)
