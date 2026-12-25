# ISSUE-0004 — Measurements screen shows Hips for males and labels female natural waist as "jeans"

- **Status:** `open`
- **Severity:** `Medium`
- **Persona & Day:** `Male & Female Users – Day 1 & Day 22`

## Steps to Reproduce
1. **Male:** Complete onboarding as Male, open `/app/(settings)/tape` (`Measurements`).
2. **Female:** Complete onboarding as Female (in metric `cm`, where the waist screen says `"Check your waist — Measure your natural waist"`), tap `+` once (`67 cm`), finish onboarding, then open the `You` tab and `/app/(settings)/tape`.

## Expected vs. Actual Behavior
- **Expected:**
  - For Male users, `Measurements` should not display `Hips` (the US Navy male body-fat formula in `shared/nutrition/estimateBodyFatPercentage.ts` ignores `hip`, and `TapeSheet.tsx` hides `Hips` for males).
  - For Female users (and metric users who measured their waist with `measured: true`), waist source labels should not falsely say `"jeans est."`, `"(jeans)"`, or `"From your jeans size in setup"`.
- **Actual:**
  - Male `Measurements` renders `Hips: 91 cm est.` even though males cannot log hips in `TapeSheet`.
  - Female `You` tab renders `Body: 55 kg · waist 67 cm (jeans)` and `Measurements` renders `67 cm jeans est.` / `"From your jeans size in setup. A tape makes your plan more accurate."`.

## Evidence
- Male UI dump (`m-d22-tape`): `TextView t='Hips'`, `TextView t='91 cm'`, `TextView t='est.'`.
- Female UI dump (`f-d01-11-you-female`): `TextView t='55 kg · waist 67 cm (jeans)'`.
- Female UI dump (`f-d22-tape`): `TextView t='jeans est.'`, `TextView t='From your jeans size in setup. A tape makes your plan more accurate.'`.

## Suspected Root Cause
- `app/app/(settings)/tape.tsx` line 23 hardcodes `const OTHERS: TapeKey[] = ["neck", "hip"]` without checking `data.sex === "female"`.
- `lib/body/startMeasurements.ts` classifies every onboarding `data.trouser` value as `source: "jeans"` even when `trouser.measured === true` or `data.sex === "female"`, and `tape.tsx` / `formatSavedWaist` hardcode `"jeans"` copy.
