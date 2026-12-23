# ISSUE-0122: Inactive Android tabs stay mounted (`Views: 910` across all 4 tabs)

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0122` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | All Android users |
| **Area** | `app/app/(tabs)/_layout.tsx` |
| **Found** | 2026-12-23 (Real Android 16 emulator `app-release.apk` profiling) |

## Summary

`AndroidTabs()` (`app/app/(tabs)/_layout.tsx:24-43`) renders `<Tabs>` without `freezeOnBlur` or `detachInactiveScreens`, keeping all 4 tab subtrees mounted and reactive to MMKV writes in the background.

## Actual Behavior

Measured via `dumpsys meminfo com.ripe.app`:

| State | TOTAL PSS | TOTAL RSS | Native Heap | Live Views |
| --- | ---: | ---: | ---: | ---: |
| Onboarding (idle) | 183.0 MB | 287.6 MB | 30.2 MB | **82** |
| Seeded `Today` (before touring tabs) | 190.3 MB | 294.3 MB | 25.7 MB | **31** |
| `Food` (after touring all tabs) | **273.2 MB** | 383.2 MB | 77.1 MB | **910** |
| `Train` | 261.9 MB | 374.0 MB | 75.6 MB | **910** |
| `You` | 267.2 MB | 379.5 MB | 77.1 MB | **910** |
| `Today` (after touring all tabs) | 267.7 MB | 380.1 MB | **78.1 MB** | **910** |

## Expected Behavior

- Inactive tabs are frozen/detached to reduce retained native views and eliminate background re-renders.

## Suggested Fix

Add `freezeOnBlur: true` and evaluate `detachInactiveScreens: true` in `AndroidTabs` `screenOptions`.

## Impact

**+68–90 MB PSS** and **~11× more live native views** retained after visiting all 4 tabs, plus wasted JS re-renders on hidden tabs whenever `meals` changes.

---
Back to [TRACKER.md](./TRACKER.md)