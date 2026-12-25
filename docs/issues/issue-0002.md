# ISSUE-0002 — OnboardingWaist silently drops displayed waist size when tapping Continue unchanged

- **Status:** `open`
- **Severity:** `High`
- **Persona & Day:** `Male User – Day 1` (also affects Female users who accept the displayed value without tapping `+/-`)

## Steps to Reproduce
1. Start fresh onboarding (`pm clear com.ripe.app`).
2. Complete Sex (`Male`), Motivations, Birth Year, Safety, Height, and Weight (`75 kg`).
3. On `Your waist size, if you know it`, observe `84 cm` displayed and `Continue` enabled (alongside a separate `Skip for now` button).
4. Tap `Continue` **without** tapping `-` or `+` on the stepper.
5. Finish onboarding and open the `You` tab (`QUICK LOG -> Waist`) and `Settings -> Measurements` (`/app/(settings)/tape`).

## Expected vs. Actual Behavior
- **Expected:** Tapping `Continue` saves the displayed waist size (`84 cm`), matching `OnboardingHeight`, `OnboardingWeight`, and `OnboardingBirthDate` which save their displayed default. Only `Skip for now` should leave `trouser` unset.
- **Actual:** `data.trouser` stays `undefined`. `You` tab displays `Waist: Add tape` and `Measurements` displays a different height/weight estimate (`93 cm est.`). By contrast, on the Female run where `+` was tapped once (`66 → 67 cm`), `67 cm` was saved.

## Evidence
- Screenshot `docs/testing/e2e-artifacts/qa-run/m-d01-07-waist-real.png` shows `Waist 84 cm` with `Continue` enabled.
- UI dump on `You` tab (`m-d01-19-you-male`) showed `Button d='Waist, Add tape'`.
- UI dump on `Measurements` (`m-d22-tape`) showed `Waist 93 cm est.`.
- Female run (`f-d01-11-you-female`, where `+` was tapped once) showed `Body: 55 kg · waist 67 cm (jeans)`.

## Suspected Root Cause
`components/onboarding/steps/basics/OnboardingWaist.tsx` never persists `shown` (`trouser`) on arrival (unlike `OnboardingWeight.tsx` and `OnboardingHeight.tsx`), only inside `save()` called by `onDecrement`/`onIncrement`.
