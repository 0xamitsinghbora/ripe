# ISSUE-0010: `Face & skin` / `Face photo` appear prominently even when user did not opt into skin goals

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0010` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Male (non-skin users) |
| **Area** | Today quick-log bar & Profile quick-log grid (`HomeQuickLog`, `ProfileQuickLog`) |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

A user who never selected `Clearer skin` in onboarding still sees `Face photo` on Today and `Face & skin` as a full quick-log card on `You`.

## Steps to Reproduce

1. Complete onboarding without selecting `Clearer skin`.
2. Inspect Today quick-log pills and the `You` tab `QUICK LOG` 2×2 grid.

## Actual Behavior

- Today displays `Body photo`, **`Face photo`**, `Waist`, `Progress`.
- `You` displays `Weight`, `Waist`, `Body photo`, **`Face & skin`**.

## Expected Behavior

- Product check: confirm whether `Face & skin` tracking should be shown to all users by default, or only emphasized after the user enables skin goals in onboarding / Settings → Skin.

## User Impact

Adds visual noise for users focused strictly on nutrition/fitness.

---
Back to [TRACKER.md](./TRACKER.md)
