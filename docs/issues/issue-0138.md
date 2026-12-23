# ISSUE-0138 — Recomposition reveal shows conflicting pace and target date

- **Severity:** Medium
- **Persona & Day:** Male User – Day 1 Onboarding (`Goal` & `Reveal`)
- **Branch:** `fix/issue-0138`

## Steps to Reproduce
1. Complete onboarding as Male, 1996, 5 ft 5 in, 65 kg, 3–4 workouts/week, Desk job, Average look, Goal: `Toned` (`62 kg`, Steady).
2. Inspect `Goal` and `Reveal` (`Creating plan`) screens.

## Expected vs. Actual Behavior
- **Expected:** Calorie delta copy and timeline copy should be mutually consistent or explain recomposition clearly (why a 3 kg net drop takes 7–12 months when cutting fat and building muscle simultaneously).
- **Actual:** `Reveal` displays `"To lose about 0.5 kg a week − 499"` right next to `"Reach 62 kg · 3 kg to lose · Jul 2027 – Dec 2027"` (at 0.5 kg/week, 3 kg would take ~6 weeks, not 7–12 months).

## Evidence
- `a_d01_goal.png`: `Today 65 kg → Goal 62 kg`, `Lose 7 kg fat, build 4 kg muscle`, `Recommended for you · 7–12 months`
- `a_d01_reveal.png`: `To lose about 0.5 kg a week − 499`, `3 kg to lose · Jul 2027 – Dec 2027`

## Suspected Root Cause
`OnboardingCreatingPlan.tsx` renders the Phase 1 deficit label (`0.5 kg a week`) alongside the total multi-phase recomposition end date without noting it's Phase 1 of a recomposition plan.
