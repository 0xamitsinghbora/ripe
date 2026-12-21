# ISSUE-0029: Minor visual polish, alignment, and clipping items

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0029` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Both |
| **Area** | Onboarding, Today, Train, You |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

Collection of small UI polish issues spotted across screenshots in dark mode on `1080×2400`.

## Steps to Reproduce

1. Walk through onboarding and all 4 tabs on `1080×2400` in dark mode.

## Actual Behavior

- Female `Today` quick-log bar clips **`Face photo`** flush against the right screen edge.
- `You` tab duplicates weight (`QUICK LOG → Weight: 82 kg` and `Body: 82 kg` row below).
- Orphaned single words in headings/subtitles: `"this?"` (Motivation), `"to?"` (Goal), `"eat"` (Reminders), `"wait."` (Push-ups), `"like"` (Food empty state).
- Giant text cursor/caret height on Onboarding Weight input.
- `Plan Reveal` **`?`** icon floats awkwardly in empty space between `YOUR DAILY TARGET` and the character.
- `Motivation` mixes 5 tinted icon badges with 2 neutral grey ones (`Clearer skin`, `To prove something`).
- `Train` `New` link and `You` `Change` link are underlined (web-like styling).
- `OnboardingInjuries` puts `"No joint pain or injuries"` at bottom above disabled `Continue`, whereas `OnboardingSafety` puts `"None of these"` at top with enabled `Continue`.

## Expected Behavior

- Clean up spacing, typography balance (`text-wrap` / copy tweaks), caret sizing, icon tint consistency, and button placement conventions.

## User Impact

Incremental polish improvements toward a calmer, tighter native UI.

---
Back to [TRACKER.md](./TRACKER.md)
