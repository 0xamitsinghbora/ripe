# ISSUE-0016: Female waist & push-up onboarding steps lack context

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0016` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Female |
| **Area** | `OnboardingWaist`, `OnboardingPushups` |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

Waist assumes numbered low-rise jeans (ignoring kurtis/salwars/S-M-L leggings/high-waist jeans), and push-ups doesn't clarify full floor vs knee/incline push-ups.

## Steps to Reproduce

1. Step through female onboarding and inspect `Your waist size, if you know it` and `How many push-ups can you do in a row?`.

## Actual Behavior

- Waist says *"Check your jeans — The waist number on the label, like 28"* with a dashed line across low-rise hips.
- Push-ups says *"Proper ones, no rest. Not sure? Try now, we'll wait."* without mentioning whether knee/incline push-ups count.

## Expected Behavior

- Offer a fallback cue (or quick tape option) for women who wear non-numbered or high-waist bottoms.
- Clarify whether "proper" push-ups means toes/floor only (and reassure users that `0` full push-ups is completely fine).

## User Impact

Causes hesitation and inaccurate self-reporting for first-time Indian female users.

---
Back to [TRACKER.md](./TRACKER.md)
