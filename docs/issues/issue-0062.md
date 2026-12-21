# ISSUE-0062: 21-day cycle/skin depth gaps & minor live UI polish

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0062` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Both (cycle/skin items Female) |
| **Area** | Onboarding, Home, Goal, Cycle, Skin, Health Connect |
| **Days** | Days 1–21+ |
| **Found** | 2026-12-21 (Live Android device + Live API + codebase audit) |

## Summary

Live visual/copy polish items plus confirmed 21-day product gaps:

- **Live UI polish:**
  - `Home` greets **`"Good night"`** at `22:42` (sounds like a farewell on open; `"Good evening"` reads warmer) and has a trailing space on **`"Monday, 21 December "`**.
  - Male `Goal` screen subtitle (`"A moderate calorie cut and 3 to 5 workouts a week."`) sits tucked slightly behind the sticky `Continue` footer on `1080×2400`.
  - `OnboardingWeight` input shows a sharp gray selection highlight rectangle around `65`.
  - `MealPlan` acne plan avoided liquid milk, though repeated `skimmed-milk paneer tikka (grilled)` **4×/week**.
- **Cycle / Skin 21-day depth & consistency:**
  - No follicular/ovulation/luteal phase labels, no luteal craving/calorie guidance, no period reminders, no daily/weekly breakout check-in or cycle/diet/water correlation.
  - No onboarding step for `menopauseStage` (`1.2 g/kg` protein floor waits until user discovers `Settings → Cycle`).
  - `cycle.tsx:55` freezes `now` across midnight and lacks a male deep-link guard.
  - `progress.tsx:61-70` always shows `"Face & skin photos"` while `Home`/`You` hide it unless `hasSkinGoal` is true.
- **Health Connect (post-21 day note):**
  - Does not read menstruation/cycle records from Health Connect.
  - `writeMeals()` (`healthConnect.ts:320`) filters to `BACKFILL_DAYS = 30`, deleting previously written Nutrition records older than 30 days on Day 31+.

## Expected Behavior

Tighten live copy/layout polish and prioritize 21-day cycle/skin guidance plus Health Connect 30-day retention fix.

## User Impact

Incremental improvements to warmth, clarity, and retention for female users over Weeks 1–3+.

---
Back to [TRACKER.md](./TRACKER.md)
