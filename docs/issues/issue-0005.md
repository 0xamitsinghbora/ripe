# ISSUE-0005 — Meal plan engine allows excessive protein overshoot during Week 1–3 adaptation ramp

- **Status:** `open`
- **Severity:** `Medium`
- **Persona & Day:** `Male User – Day 1`

## Steps to Reproduce
1. Complete Male onboarding (Day 1 targets: `1,931 kcal`, **`86 g` protein**, `291 g` carbs, `47 g` fat — Week 1 of 3-week GI adaptation ramp).
2. Log `2 eggs and 2 whole wheat toast` (`326 kcal`, `20 g` protein).
3. Go to `Food` -> `Make my plan`, keep defaults, tap `Make my plan`.
4. Inspect today's planned macros on the `Food` tab (`m-d01-23-mealplan-done`) and unlogged day (`m-d22-food`).

## Expected vs. Actual Behavior
- **Expected:** During Weeks 1–3 (`adaptationWeek < 4`), the meal engine should respect the ramped protein target tightly (not overshooting by ~22–36%) so users ease into higher protein gradually without GI discomfort, and avoid large single-meal protein boluses (`51 g` in one lunch).
- **Actual:** Day 1 Food tab showed **`Protein 117 g`** (+36% above the `86 g` target!), with Lunch alone containing **`51 g` protein** (`Chicken Tikka Thali with Kala Chana & Roti`). The unlogged plan day itself hit **`105 g` protein** (+22% above `86 g`).

## Evidence
- Male Day 1 Today target (`m-d01-17-today-logged`): `1,931 kcal`, `86 g` protein.
- Male Day 1 Food tab (`m-d01-23-mealplan-done`): `Today · 1,893 kcal`, `Protein 117 g`, `Target 1,931 kcal`.
- Male Day 1 Swap sheet (`m-d01-24-swap-sheet.png`): `Lunch · 675 kcal · 51 g protein`.
- Male Day 22 unlogged Food tab (`m-d22-food`): `Today · 1,844 kcal`, `Protein 105 g`.
- `server/src/plans/engine/mealEngineTypes.ts` line 172 sets `TOLERANCE.proteinCeiling = 1.25` unconditionally even when `req.adaptationWeek < 4`.

## Suspected Root Cause
`server/src/plans/engine/mealEngineValidation.ts` and `mealEngineTypes.ts` use the same wide `TOLERANCE.proteinCeiling = 1.25` (25% overshoot allowed) during Weeks 1–3 ramp (`req.adaptationWeek < 4`) as in Week 4. Tightening the ceiling during ramp weeks (e.g. `1.12` when `adaptationWeek < 4`) keeps planned protein close to the gentle ramp target without breaking Week 4 golden snapshots or high-protein diets.
