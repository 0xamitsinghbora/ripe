# ISSUE-0021: Day-1 weigh-in prompts contradict onboarding weight entry and each other

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0021` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Both |
| **Area** | Today Coach notes, Profile `Progress` row, Progress screen, Plan Reveal |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

Immediately after onboarding weight entry, multiple screens nag the user to log weight and state conflicting cadences (weekly vs 3×/week).

## Steps to Reproduce

1. Complete onboarding entering current weight (`82 kg` male / `62 kg` female).
2. Log a meal, inspect Today Coach notes, `You` tab `Progress` row, and `Progress` screen CTA.

## Actual Behavior

- Today Coach notes: **`"Time to weigh in — A weekly weigh-in keeps your targets honest."`**
- Profile `Progress` row: **`"Log your weight to start the line"`** (even though `Weight: 62 kg` is shown right above).
- Progress CTA: **`"Log today's weight"`** (already entered minutes ago).
- Plan Reveal footer: **`"Weigh in 3 times this week and we'll lock in your real date."`** (contradicts "weekly weigh-in").

## Expected Behavior

- Suppress Day-1 weigh-in prompts immediately after onboarding and unify weigh-in frequency wording across screens.

## User Impact

Makes the app feel forgetful on the user's very first session.

---
Back to [TRACKER.md](./TRACKER.md)
