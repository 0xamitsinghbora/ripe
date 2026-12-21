# ISSUE-0017: Skin settings screen pushes the personalized routine below the fold

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0017` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Female (any Skin user) |
| **Area** | `settings/skin` |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

After concerns are saved, opening `You → Skin` shows all 7 checkboxes filling the viewport and pushes the actual Morning / Evening routine below the fold.

## Steps to Reproduce

1. Save `Breakouts` and `Dull skin` during onboarding.
2. Open `You` → `Skin`.

## Actual Behavior

- Checkboxes occupy the full initial screen; only `MORNING` heading and the first two steps peek at the bottom.

## Expected Behavior

- When concerns are already configured, show the actionable Morning/Evening routine first with a compact editable concerns chip/summary at the top.

## User Impact

Users revisiting `Skin` to follow their routine have to scroll past setup controls every time.

---
Back to [TRACKER.md](./TRACKER.md)
