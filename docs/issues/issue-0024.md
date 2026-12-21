# ISSUE-0024: Android copy says `"Connect Health"` instead of `"Health Connect"`

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0024` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Both (Android) |
| **Area** | `OnboardingDailyMovement` |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

Daily Movement footnote uses the iOS name `Health` instead of Android's `Health Connect`.

## Steps to Reproduce

1. On Android, reach `What's your day like?` in onboarding.

## Actual Behavior

- Footnote says: **`"Connect Health later and we'll use your real steps."`** (Profile correctly says `Health Connect`.)

## Expected Behavior

- Use `Health Connect` on Android and `Apple Health` on iOS.

## User Impact

Platform terminology mismatch for Android users.

---
Back to [TRACKER.md](./TRACKER.md)
