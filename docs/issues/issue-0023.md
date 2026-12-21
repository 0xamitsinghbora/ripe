# ISSUE-0023: Unit & handy-measure inconsistencies on Waist and Poha item detail

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0023` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Both |
| **Area** | `OnboardingWaist`, Meal Item Detail |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

Onboarding Waist is hardcoded to inches even in metric mode, and Poha's gram editor mixes `ml` handy measures and suggests `1 palm`.

## Steps to Reproduce

1. Switch Height to `cm` and Weight to `kg` in onboarding → check Waist unit.
2. Open `Poha` item detail (`g` input) → inspect `Handy measures`.

## Actual Behavior

- Waist is hardcoded to **`in`** with no `cm` toggle even though `Units` is saved as **`kg · cm`**.
- Poha (`Exact weight: g`) shows **`1 katori, 150 ml`** and **`1 tbsp, 15 ml`** (mixing `ml` into a gram input) and offers **`1 palm, about 100 g`** (normally a protein portion cue).

## Expected Behavior

- Support `cm / in` toggle on Waist (defaulting thoughtfully), and tailor handy measures & units to the food type and weight unit.

## User Impact

Small friction points that make measurements feel inconsistent.

---
Back to [TRACKER.md](./TRACKER.md)
