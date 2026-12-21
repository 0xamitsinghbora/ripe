# ISSUE-0042: `OnboardingWaist` `cm` stepper jumps `+3 cm` (+1 in), auto-saves guess, adds `+1.5 in`, lacks a11y labels

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0042` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Both (especially metric/Indian users & female users measuring natural waist) |
| **Area** | `components/onboarding/steps/basics/OnboardingWaist.tsx`, `shared/body/assessBody.ts`, `app/app/(settings)/tape.tsx` |
| **Days** | Day 1 (and whenever viewing Measurements) |
| **Found** | 2026-12-21 (Live Android device + codebase audit) |

## Summary

Multiple bugs affect the Waist onboarding step in `cm` mode: tapping `+` jumps by 1 inch (`91 → 94 cm`), untouched estimates auto-save as real jeans sizes, female `"natural waist"` copy silently gets `+1.5 in` vanity offset, helper copy shows inch examples (`like 32.` / `like 28`) while in `cm` mode, and `+/-` buttons have empty accessibility labels.

## Steps to Reproduce

1. Reach Waist onboarding step on an India locale phone (defaults to `cm`, e.g., `Waist size in centimetres, 91`).
2. Tap `+` once.

## Actual Behavior

- **Live-confirmed on phone:** `Waist size in centimetres, 91` jumped straight to **`94`** (+3 cm / +1 inch) because `onIncrement` calls `save(shown + 1)` in inches.
- **Live-confirmed on phone:** Both `-` and `+` buttons expose `content-desc=""`.
- **Live-confirmed on phone:** Male shows `"like 32."` next to `91 cm`; female shows `"like 28"` and `"or measure your natural waist"` next to `71 cm`.
- `useEffect` (`OnboardingWaist.tsx:56-64`) saves the BMI guess on mount even if untouched (`You` shows `Waist, 94 cm (jeans)`).
- `trouserBodyFat` (`assessBody.ts:82, 92-93`) unconditionally adds `TROUSER_EXTRA_IN = 1.5` (`+3.8 cm`), inflating body fat % for females entering natural waist.

## Expected Behavior

Step by `1 cm` in `cm` mode, add `accessibilityLabel` to `-`/`+`, show cm examples when `cm` is selected, only save after user interaction, and do not add `TROUSER_EXTRA_IN` to measured natural waists.

## User Impact

Inaccurate body fat % estimates on Day 1, broken stepper precision for metric users, and unlabeled controls for screen readers.

---
Back to [TRACKER.md](./TRACKER.md)
