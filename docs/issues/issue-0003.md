# ISSUE-0003 — OnboardingWeight clips screen title under keyboard and shows sharp grey box on Android

- **Status:** `open`
- **Severity:** `Medium`
- **Persona & Day:** `Male & Female Users – Day 1`

## Steps to Reproduce
1. Start fresh onboarding on a 360×640 dp Android emulator (`Small_Phone`).
2. Advance to `OnboardingWeight` (`Your weight today`).
3. Wait ~350 ms for the numeric keyboard to auto-open.

## Expected vs. Actual Behavior
- **Expected:** The step title (`Your weight today`), subtitle, numeric weight input (`65`), unit toggle (`kg / lb`), and `Continue` button remain cleanly visible above the numeric keyboard with no harsh rectangular background box around the number in dark mode.
- **Actual:** The outer `ScrollView` scrolls `"Your weight today"` completely off-screen leaving only `"Morning is best, but a guess is fine."` visible under the header bar, and Android renders a sharp-cornered grey rectangular selection box behind `65` because `selectTextOnFocus` is paired with `selectionColor={color("text", 0.2)}` and generous vertical `EditText` height.

## Evidence
- Screenshots: `docs/testing/e2e-artifacts/qa-run/m-d01-07-waist.png` (Male weight screen) and `docs/testing/e2e-artifacts/qa-run/f-d01-04-weight.png` (Female weight screen).
- UI dump shows `"Your weight today"` absent from the visible hierarchy when the keyboard is open; `EditText` bounds `[132,292-324,458]` (166 px tall box).

## Suspected Root Cause
- `components/onboarding/steps/basics/OnboardingWeight.tsx`: `selectTextOnFocus` + `selectionColor={color("text", 0.2)}` produces a solid dark-grey rectangular fill across the entire tall `TextInput` glyph box on Android dark mode, and generous `container` padding + `ScrollView` allows the title to scroll above the viewport when the keyboard rises.
- `components/onboarding/planSteps.tsx`: `OnboardingWeight` uses `scrollView: true` (causing keyboard avoidance to push the title above the viewport).
