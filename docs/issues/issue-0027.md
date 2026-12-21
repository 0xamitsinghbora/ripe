# ISSUE-0027: Meal plan wizard copy & missing bottom scroll fades above sticky footers

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0027` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Both |
| **Area** | `screen-mealPlan-generate` (Steps 1 & 3), `OnboardingPlan`, `OnboardingSkin` |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

Ramadan fasting is labeled just `Fasting`, Step 3 mentions `tools` with no picker, and sticky footers slice scrolling cards sharply without a fade.

## Steps to Reproduce

1. Open Meal Plan wizard Steps 1 and 3, Plan Reveal, and Skin onboarding.

## Actual Behavior

- Step 1 labels *"Sehri before dawn, iftar at sunset"* simply **`Fasting`** (confusing for IF / Navratri / Ekadashi fasting).
- Step 3 subtitle says *"Recipes fit the time and tools you have"*, with no tools selector shown.
- Sticky footers abruptly clip `Gentle 3-week ramp` (Plan Reveal), `Dinner` pills (Meal Plan Step 3), and `Sensitive skin` (Skin onboarding) with no bottom scroll fade cue.

## Expected Behavior

- Label Ramadan fasting explicitly (or offer IF alongside it), align Step 3 copy with visible controls, and add subtle bottom scroll fades above sticky footers.

## User Impact

Small usability and polish friction across multi-step flows.

---
Back to [TRACKER.md](./TRACKER.md)
