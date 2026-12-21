# ISSUE-0011: PCOS and Skin selections are not reflected in macros, pace options, or Plan Reveal

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0011` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Female |
| **Area** | Nutrition targets, Goal & Plan Reveal (`OnboardingSafety`, `OnboardingTwinGoal`, `OnboardingPlan`) |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

Selecting `PCOS or PCOD` + `Breakouts` + `Dull skin` still produces a 61% carb / 22% fat plan, keeps `Faster` pace enabled, omits PCOS/skin notes on Plan Reveal, and includes late-day filter coffee.

## Steps to Reproduce

1. Complete female onboarding selecting `Clearer skin` → `Breakouts`, `Dull skin` and Safety → `PCOS or PCOD`.
2. Reach Goal and Plan Reveal, then generate a `Veg` meal plan.

## Actual Behavior

- Safety promises *"Steady pace, more fibre, fewer refined carbs"*, yet the Goal screen still enables **`Faster`** pace with zero PCOS note.
- Plan Reveal target (`1,800 kcal`): **`75 g protein (16.7%)`**, **`276 g carbs (61.3%)`**, **`44 g fat (22.0% — borderline low for hormone health)`**.
- Neither **PCOS** nor **Breakouts / Dull skin** is mentioned anywhere on Plan Reveal (above or below the fold).
- Generated `Veg` + `PCOS` + `Breakouts` meal plan included **`Paneer Tikka Thali`**, **`Rice`**, **`Fresh Homemade Dahi`**, and **`Filter Coffee & Makhana`** as the **evening snack** (late caffeine). Shopping list had **`58 items left`**.

## Expected Behavior

- Adjust macro splits appropriately for PCOS (moderate/lower glycemic carbs, adequate healthy fats and protein) and reflect active safety/skin rules explicitly on Plan Reveal.
- Confirm whether `Faster` pace should be discouraged/guarded for PCOS.
- Avoid caffeinated drinks like filter coffee in evening/late snack slots.

## User Impact

Directly breaks the trust promise made on the Safety and Skin onboarding screens.

---
Back to [TRACKER.md](./TRACKER.md)
