# ISSUE-0061: 21-day schedule, notification, pause, and math edge cases

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0061` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Both |
| **Area** | Notifications, Meal Prep, Workout Stats, Projections, Worklets |
| **Days** | Days 1–21 |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

Consolidated low-severity 21-day edge cases confirmed in code:

- **`BatchPrep.tsx:82`:** Uses `startOfWeek(new Date())` (`weekStartsOn: 0`, Sunday) while `mealEngine.ts:2659` plans Monday–Sunday, resetting ticks on Sunday itself.
- **`notifications.ts:52`:** `WATCHED_KEYS` omits `active_meal_plan` and `day_targets`; `weekToSunday` hardcodes Monday start; `planner.ts:660` prints `"of 7 days logged"` ignoring `skippedDays` and partial Week 1.
- **`planner.ts:442-444, 543-574`:** Ramzan mode bypasses `maxPerDay`, `quietHours`, and night-shift rollover (`04:00, 19:00, 20:30, 22:30`).
- **`useDayCalorieTarget.ts:17-29`, `widgets/snapshot.ts:31-38`:** Plan pause replaces calories with `maintenanceKcal` while keeping deficit/surplus macro grams.
- **`statistics/bodyweight.tsx:26`:** Defaults to `"3 months"` (weekly averages), leaving Week 1 users with 1 dot.
- **`usePlanRoutines.ts:29-35, 117`:** Stale across midnight while app stays mounted.
- **`futureSelf.ts:66-85`:** Anchors projection to `data.weight` at `phaseStartedAt`, causing Week 1 backward jumps when ahead of plan.
- **`computeProteinTarget.ts:86`:** `sedentary` + `liftingExperience !== "none"` ignores lifting experience on `lose`/`maintain`.
- **`checkIn.ts:587-595`:** Omits `maxDeficitRatio: LIFESTYLE_MAX_DEFICIT_RATIO` when computing `hitCalorieFloor` for PCOS.
- **`computeCalorieTarget.ts:15-16`:** Male calorie floor is `1600` (vs commonly cited `1500`).
- **`lib/ui/getColor.ts:14-19`:** Default param `scheme = resolveInitialScheme()` inside `"worklet"` (latent UI-thread crash risk if ever called on UI thread without passing `scheme`; currently all callers are JS-thread).

## Expected Behavior

Address each edge case in focused follow-up PRs with unit tests.

## User Impact

Minor inconsistencies around week boundaries, pauses, shift work, and early-week charts.

---
Back to [TRACKER.md](./TRACKER.md)
