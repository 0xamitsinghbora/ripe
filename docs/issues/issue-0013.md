# ISSUE-0013: `"Time to weigh in"` Coach note fires on Period Day 1 and right after onboarding

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0013` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Female |
| **Area** | Today Coach notes & Cycle integration |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

After entering `62.0 kg` in onboarding and logging `Period · Day 1` (Medium flow, Cramps) with `Hide weight jumps` ON, Today still asks her to weigh in.

## Steps to Reproduce

1. Complete female onboarding (`62 kg`).
2. Tap `Log period` on Today, pick `Today`, `Medium`, `Cramps`, and save.
3. Log a meal so Today shows Coach notes, then scroll down.

## Actual Behavior

- Coach notes displays **`"Time to weigh in — A weekly weigh-in keeps your targets honest."`** on Day 1 during active menstruation.
- No Coach note acknowledges `Period · Day 1`, hydration for cramps, or PCOS/skin.

## Expected Behavior

- Suppress weigh-in prompts on Day 1 (onboarding already collected today's weight) and during period days when `Hide weight jumps` is enabled.

## User Impact

Poor sensitivity and contradicts the Cycle setting promise that period weigh-ins are handled gently.

---
Back to [TRACKER.md](./TRACKER.md)
