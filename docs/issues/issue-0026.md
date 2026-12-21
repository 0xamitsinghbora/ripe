# ISSUE-0026: Reminders preview timestamp contradicts toggle copy & heavy dark-mode switches

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0026` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Both |
| **Area** | `OnboardingReminders` |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

At `1:00`, the water reminder preview says `2h ago` (11 AM), contradicting `Twice in the afternoon`.

## Steps to Reproduce

1. Advance onboarding to `A nudge at the times you eat`.

## Actual Behavior

- Preview clock reads `1:00`, while `Time for a glass of water` says **`2h ago`** (11:00 AM), contradicting the toggle subtitle **`Twice in the afternoon`**.
- Dark-mode active switches render as stark black circles inside bright white pills.

## Expected Behavior

- Match preview times to the described schedule and soften dark-mode Switch contrast/proportions.

## User Impact

Minor copy contradiction and visual heaviness on the reminders step.

---
Back to [TRACKER.md](./TRACKER.md)
