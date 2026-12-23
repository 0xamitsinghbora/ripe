# ISSUE-0131: `Food` tab is the heaviest screen during scroll & tab switching

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0131` |
| **Status** | `open` |
| **Priority** | **P3** |
| **Persona** | All mobile users switching to `Food` tab |
| **Area** | `app/app/(tabs)/diet.tsx`, `components/diet/DietPlanView.tsx` |
| **Found** | 2026-12-23 (Real Android 16 emulator `app-release.apk` profiling) |

## Summary

Per-tab `dumpsys gfxinfo` + `meminfo` shows `Food` has ~2× the slow UI thread frames and 3–4× the p99 latency of the other 3 tabs.

## Actual Behavior

| Tab | Frames | Janky % | p50 (ms) | p95 (ms) | p99 (ms) | Slow UI Thread | TOTAL PSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **`Food`** | 143 | **15.38%** | **30** | **53** | **200** | **21** | **273.2 MB** |
| `You` | 150 | 10.67% | 26 | 44 | 53 | 11 | 267.2 MB |
| `Today` | 146 | 10.27% | 26 | 42 | 46 | 9 | 267.7 MB |
| `Train` | 144 | 9.72% | 26 | 44 | 65 | 11 | 261.9 MB |

*(Note: emulator uses `swiftshader_indirect` software GLES, inflating raw p50 across all tabs; re-verify on physical hardware.)*

## Expected Behavior

- `Food` frame jank and p99 match `Today` / `Train` / `You`.

## Suggested Fix

1. Share parsed `meals` cache (`ISSUE-0119`) and avoid calling `useAllMeals().filter(...)` directly in `diet.tsx:39`.
2. Memoize meal cards in `DietPlanView.tsx:223` and defer secondary cards (`Shopping list`, `Prep tonight`, festival banner).
3. Re-measure `gfxinfo` on a physical Android device.

## Impact

Noticeable stutter when opening and scrolling the `Food` tab, worst on lower-end Android devices.

---
Back to [TRACKER.md](./TRACKER.md)