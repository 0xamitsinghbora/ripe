# ISSUE-0018: Safety screen uses identical square checkboxes for different selection behaviors

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0018` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Female |
| **Area** | `OnboardingSafety` |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

`None of these` (clears & auto-advances), `I'm pregnant` / `I'm breastfeeding` (single-select), and multi-select conditions all render as identical square checkboxes.

## Steps to Reproduce

1. Select `Female` in onboarding and advance to `Does any of this apply to you?`.

## Actual Behavior

- All 6 rows use identical square checkboxes despite three distinct interaction behaviors.

## Expected Behavior

- Visually separate or style single-select/auto-advance options differently from multi-select conditions.

## User Impact

Slightly misleading affordance on a health-safety step.

---
Back to [TRACKER.md](./TRACKER.md)
