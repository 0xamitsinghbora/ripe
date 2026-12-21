# ISSUE-0028: Skin onboarding offers three ways to leave without selecting anything

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0028` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Female (any Skin user) |
| **Area** | `OnboardingSkin` |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

`None` row, `Skip` text button, and an already-enabled `Continue` button all advance with nothing selected.

## Steps to Reproduce

1. Select `Clearer skin` in motivation and advance to the Skin concerns onboarding step.

## Actual Behavior

- Screen displays **`None`** (top checkbox), **`Skip`** (text button above CTA), AND an enabled **`Continue`** button simultaneously.

## Expected Behavior

- Keep at most one clear skip/none escape alongside `Continue` (or disable `Continue` until an option is tapped).

## User Impact

Unnecessary decision clutter on an optional onboarding step.

---
Back to [TRACKER.md](./TRACKER.md)
