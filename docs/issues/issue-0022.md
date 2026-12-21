# ISSUE-0022: Push-ups counter displays `0` while `Continue` is disabled

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0022` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Both |
| **Area** | `OnboardingPushups` / `PushupCounter` |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

The push-ups step displays a large `0` readout at rest, yet `Continue` remains disabled until the user explicitly taps the `0` chip or `+`.

## Steps to Reproduce

1. Reach `How many push-ups can you do in a row?` during onboarding.

## Actual Behavior

- Counter shows **`0`**, a **`0`** chip sits underneath, and **`Continue` is DISABLED**.

## Expected Behavior

- Show `—` (unset) until a chip or `+`/`−` is tapped, or pre-select the `0` chip visually if `0` is the intended default.

## User Impact

Traps beginners who genuinely do 0 push-ups into wondering why `Continue` won't work.

---
Back to [TRACKER.md](./TRACKER.md)
