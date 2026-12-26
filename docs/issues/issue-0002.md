# ISSUE-0002: iOS onboarding promises Apple Health step sync even though it is unavailable

- **Severity:** Medium
- **Persona & Day:** Male & Female Users — Day 1 (Onboarding → Daily Movement)
- **Status:** open

## Steps to Reproduce
1. Complete onboarding on iOS up to `"What's your day like?"`.
2. Read the note at the bottom of the screen.
3. Finish onboarding and open **You → Apple Health**.

## Expected vs. Actual Behavior
- **Expected:** Onboarding should not promise a feature that is unavailable on iOS.
- **Actual:** Onboarding displays `"Connect Apple Health later and we'll use your real steps."`, while **You** displays `"Apple Health — Not available"`.

## Evidence
- Live iOS `ui.tree` on `10-walking`: `"Connect Apple Health later and we'll use your real steps."`
- Live iOS `ui.tree` on `tab-you-scrolled-1`: `"Apple Health, Not available"`
- Source: `components/onboarding/steps/basics/OnboardingDailyMovement.tsx` lines 47-51.

## Suspected Root Cause
`OnboardingDailyMovement.tsx` unconditionally renders an Apple Health promise on non-Android platforms even though HealthKit is not implemented.
