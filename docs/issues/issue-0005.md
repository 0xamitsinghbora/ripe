# ISSUE-0005: Onboarding Skin step leaves `Continue` enabled with no selection next to `Skip`

- **Severity:** Low
- **Persona & Day:** Female User (Persona B) — Day 1 (Onboarding → Skin)
- **Status:** open

## Steps to Reproduce
1. Select `Female` and `Clearer skin` in onboarding, then advance to `"Anything you'd like to help your skin with?"`.
2. Without tapping `None` or any skin concern, inspect the footer buttons.

## Expected vs. Actual Behavior
- **Expected:** `Continue` is disabled until the user selects `None` or a concern (since `Skip` already handles leaving it unset).
- **Actual:** Both `Skip` and a solid-white enabled `Continue` appear simultaneously with zero selection (`05-screen.jpg`).

## Evidence
- Live iOS screenshot `05-screen.jpg` on Persona B.
- Source: `components/onboarding/steps/basics/OnboardingSkin.tsx` and `components/onboarding/planSteps.tsx`.

## Suspected Root Cause
The skin step's `completed` predicate returns `true` even when `data.skinConcerns === undefined`.
