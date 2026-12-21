# ISSUE-0004: Weight-delta, weekly rate, and goal-date inconsistencies across Goal, Plan Reveal, Profile & Progress

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0004` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | Both |
| **Area** | Goal math & copy (`OnboardingTwinGoal`, `OnboardingPlan`, Profile header, Progress screen) |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

Rounded numbers disagree between adjacent labels on Goal, Plan Reveal, Profile, and Progress (e.g., `82 → 75 kg` labeled `Lose 8 kg fat`, `Lose 1.5 kg` above `62 → 61 kg`).

## Steps to Reproduce

1. **Male:** Set `82 kg`, shape `Soft`, goal `Slim` (`75 kg`, `Steady`). Inspect Goal, Plan Reveal, and `You` tab.
2. **Female:** Set `62 kg`, shape `Average`, goal `Toned` (`56 kg`, `Steady`). Inspect Plan Reveal, `You` tab, and `Progress` screen.

## Actual Behavior

- **Male Goal & Plan Reveal:** `Today 82 kg → Goal 75 kg` (`−7 kg`), yet both screens state **`Lose 8 kg fat` / `8 kg to lose`** without mentioning any muscle gain delta to explain the extra `1 kg`.
- **Male weekly rate/deficit:** Plan Reveal says **`To lose 0.55 kg a week`** with **`− 635 kcal`** (`0.55 × 7700 / 7 = 605 kcal`); Profile header says **`Losing 0.6 kg a week`**.
- **Female Progress milestone:** Heading reads **`Lose 1.5 kg by 22 Feb`**, while the dots directly underneath read **`62 kg Today` → `61 kg 22 Feb`** (looks like `1 kg`).
- **Female Goal date:** Plan Reveal says **`Jul 2027 – Nov 2027`**, Profile `Goal` row says **`August 2027`**, Progress says **`about 35 weeks to go`** (`≈ Aug 2027`) with no date under the `Goal` dot.

## Expected Behavior

- Keep rounding consistent across screens so `start - target` matches the displayed delta (or show `+X kg muscle` explicitly — the Female Goal screen did this well with `"Lose 8 kg fat, build 2 kg muscle"`).
- Derive displayed weekly rate, calorie deficit, and ETA from the same rounded source value across Plan Reveal, Profile, and Progress.

## User Impact

Makes the plan engine look buggy even when the underlying math is just inconsistently rounded.

---
Back to [TRACKER.md](./TRACKER.md)
