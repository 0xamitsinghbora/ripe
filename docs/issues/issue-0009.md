# ISSUE-0009: `Add measurements` sheet disables `Save` despite highlighted values and contradicts onboarding waist guidance

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0009` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Both (found on Male) |
| **Area** | Settings Tape sheet (`settings/tape`) |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

The `Add measurements` bottom sheet shows highlighted values (`38 / 97 / 96 cm`) with `Save` disabled, asks `Hips` for males, and switches waist guidance from jeans label to navel.

## Steps to Reproduce

1. Complete male onboarding (`34 in` jeans waist).
2. Open `You` → `Waist` (`Add tape`) to open the `Add measurements` sheet.

## Actual Behavior

- Pickers visually highlight `38 cm`, `97 cm`, `96 cm`, yet the **`Save`** button is **`DISABLED`** until the user interacts with a picker.
- `HOW TO MEASURE` instructs measuring waist **`directly over the navel`**, contradicting onboarding's **`Check your jeans`** label guidance.
- Asks **`Hips`** for male users without explaining why (male U.S. Navy body-fat uses only neck + waist).

## Expected Behavior

- Either enable `Save` when values are pre-selected or visually mark untouched pickers as unset.
- Align waist-measurement instructions between onboarding and Settings (and briefly note if hips are used for waist-to-hip ratio).

## User Impact

Confusing dead button on first open and inconsistent measurement methodology.

---
Back to [TRACKER.md](./TRACKER.md)
