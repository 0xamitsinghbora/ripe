# ISSUE-0130: Legacy `.runOnJS(true)` gesture calls under New Arch / Reanimated 4

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0130` |
| **Status** | `open` |
| **Priority** | **P3** |
| **Persona** | Users interacting with sliders and Today week-strip swipes |
| **Area** | `app/app/(tabs)/index.tsx`, `components/ui/Slider.tsx` |
| **Found** | 2026-12-23 (React Native best-practices audit) |

## Summary

3 remaining `.runOnJS(true)` gesture calls exist on Reanimated `~4.1.1` + `react-native-worklets` `0.5.1` + New Architecture:
- `app/app/(tabs)/index.tsx:78`
- `components/ui/Slider.tsx:30, 37`

## Actual Behavior

Moves gesture callbacks off the UI thread with legacy bridge semantics instead of UI-thread worklets / `scheduleOnRN`.

## Expected Behavior

- Gesture logic stays on the UI thread; JS callbacks use `scheduleOnRN` from `react-native-worklets` when required.

## Suggested Fix

Keep drag/swipe calculations in shared values/worklets and replace `.runOnJS(true)` with `scheduleOnRN`.

## Impact

Minor frame/interaction latency under busy JS thread conditions.

---
Back to [TRACKER.md](./TRACKER.md)