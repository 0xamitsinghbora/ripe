# ISSUE-0003: Onboarding Waist `in`/`cm` toggle is 38pt tall (below iOS HIG 44pt minimum)

- **Severity:** Medium
- **Persona & Day:** Male & Female Users — Day 1 (Onboarding → Waist)
- **Status:** open

## Steps to Reproduce
1. Complete onboarding on iOS to `"Your waist size, if you know it"`.
2. Inspect the `in` / `cm` toggle button bounds via `ui.tree` or VoiceOver.

## Expected vs. Actual Behavior
- **Expected:** Toggle segments are at least `44pt` tall, matching Height and Weight unit toggles.
- **Actual:** `in` and `cm` buttons measure `40×38pt`.

## Evidence
- Live iOS `ui.tree` on `08-weight-filled`:
  - `label='in' f={'height': 38, 'width': 40, 'x': 314, 'y': 413}`
  - `label='cm' f={'height': 38, 'width': 40, 'x': 354, 'y': 413}`
- Source: `components/onboarding/steps/basics/OnboardingWaist.tsx` line 141 (`<SegmentedControl size="sm" ... />`).

## Suspected Root Cause
`OnboardingWaist.tsx` explicitly selects `size="sm"` (`38pt`) instead of `size="md"` (`44pt`).
