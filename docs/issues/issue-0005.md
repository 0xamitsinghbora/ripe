# ISSUE-0005: Height ruler clips "7 ft" label on the right edge ("7 f")

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0005` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Male |
| **Area** | Onboarding Height (`ft · in` mode) |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

On a `1080×2400` phone in `ft · in` mode at the male default (`5 ft 5 in`), the `7 ft` label is clipped to `7 f` at the right viewport edge.

## Steps to Reproduce

1. Select `Male` in onboarding and advance to `How tall are you?`.
2. Observe the default `ft · in` ruler on a `1080×2400` display.

## Actual Behavior

- `7 ft` label bounds center at `x=1030` on a `1080px` wide screen, visibly clipping the `"t"` so it reads **`7 f`**.
- `cm` mode (`150 / 160 / 170 / 180`) and female `ft · in` default (`4 ft / 5 ft / 6 ft`) are not clipped.

## Expected Behavior

- Add horizontal clip margins or suppress ruler tick labels whose rendered width extends past the viewport edges.

## User Impact

Visually broken text on one of the very first onboarding screens.

---
Back to [TRACKER.md](./TRACKER.md)
