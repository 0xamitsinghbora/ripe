# ISSUE-0012: Onboarding exercise frequency (`Once or twice a week`) is ignored everywhere

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0012` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Female |
| **Area** | Goal screen, Plan Reveal & Workout Plan generator |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

Despite choosing `Once or twice a week` during onboarding, Goal, Plan Reveal, and the Workout Generator all default to 4 days / `3 to 5 workouts a week` and `60 min`.

## Steps to Reproduce

1. During female onboarding, select `Once or twice a week` on `How much do you exercise?`.
2. Check Goal pace subtitle, Plan Reveal workout row, and `Train` → `Build my plan`.

## Actual Behavior

- Goal screen pace subtitle reads: **`"A moderate calorie cut and 3 to 5 workouts a week."`**
- Plan Reveal reads: **`"3 to 5 workouts a week"`**.
- Workout generator defaults to **4 days (`M, T, T, F`)** and **`60 min`** per workout.

## Expected Behavior

- Seed workout plan frequency, default days, and onboarding copy from the user's selected exercise frequency (e.g., 2 days/week for `Once or twice a week`).

## User Impact

Makes the onboarding questionnaire feel ignored and overwhelms newer exercisers with a 4-hour/week plan.

---
Back to [TRACKER.md](./TRACKER.md)
