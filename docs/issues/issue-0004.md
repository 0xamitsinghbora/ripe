# ISSUE-0004: Small iOS accessibility frames on Train `New`, You `Change`, and Onboarding `Back`

- **Severity:** Medium
- **Persona & Day:** Male & Female Users — Day 1 (Onboarding, Train, You)
- **Status:** open

## Steps to Reproduce
1. Open onboarding step 2 (`Back` button), **Train** tab (`New` button), and **You** tab (`Change` button) on iOS.
2. Inspect accessible frame sizes via `ui.tree` or VoiceOver.

## Expected vs. Actual Behavior
- **Expected:** Primary interactive controls have an accessible layout frame of at least `44×44pt` (Apple HIG).
- **Actual:**
  - Onboarding `Back`: `40×40pt`
  - **Train** `New` (`New routine`): `34×20pt`
  - **You** `Change` (`Change daily targets`): `53.5×20pt`

## Evidence
- Live iOS `ui.tree`:
  - `01-basics`: `label='Back' f={'height': 40, 'width': 40}`
  - `tab-train`: `label='New routine' f={'height': 20, 'width': 34}`
  - `tab-you`: `label='Change daily targets' f={'height': 20, 'width': 53.5}`
- Sources: `components/onboarding/OnboardingStepLayout.tsx`, `components/workout/train/SectionHead.tsx`, `components/profile/ProfileTargets.tsx`.

## Suspected Root Cause
Controls rely on `hitSlop` around small text/icon frames rather than giving the `PressableScale` itself `minHeight: minTouch` / `minWidth: minTouch` (`44pt`).
