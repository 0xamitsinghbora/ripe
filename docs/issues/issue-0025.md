# ISSUE-0025: Capture bar truncates meal text while typing, shows noisy Coach chip, and hardcodes `72 kg` placeholder

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0025` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Both |
| **Area** | `components/capture/CaptureBar.tsx` |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

Camera/mic icons remain inside the bar while typing so meal text scrolls off-screen; an `Ask coach` chip floats over obvious meal logs; placeholder suggests `72 kg` regardless of user weight.

## Steps to Reproduce

1. On Today, tap the capture bar and type `2 boiled eggs and 1 bowl poha`.
2. Wait on Today (Female profile `62 kg`) and observe rotating placeholders.

## Actual Behavior

- Camera and mic icons remain visible, clipping input text to **`"oiled eggs and 1 bowl poha"`**.
- A floating **`Ask coach: “2 boiled eggs and 1 bo...”`** chip appears directly above an obvious meal log.
- Rotating placeholder reads **`"Log weight 72 kg"`** for a `62 kg` user.
- Accessibility `t=` text (`"Ask what to eat next"`) disagrees with the visible rotating placeholder.

## Expected Behavior

- Collapse/hide camera & mic icons while typing (or allow multiline expansion), show the `Ask coach` chip mainly for question-like input, and personalize or generalize the weight example.

## User Impact

Reduces readability and polish on the app's primary logging control.

---
Back to [TRACKER.md](./TRACKER.md)
