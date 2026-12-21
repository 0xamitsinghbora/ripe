# ISSUE-0043: Switching sex in `OnboardingSex` leaves stale sex-specific answers

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0043` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Both |
| **Area** | `components/onboarding/steps/basics/OnboardingSex.tsx` |
| **Days** | Day 1 (onboarding) |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

Going back to `OnboardingSex` and switching sex only updates `sex`, leaving `pushups`, `trouser`, `look`, `goalBodyFat`, `goalExtraMuscle`, `maternity`, and `lifestyleConditions` (`pcos`) intact.

## Steps to Reproduce

1. Pick Female, answer push-ups (`10–19`, band 2), waist, look, and goal BF (`23%`).
2. Tap Back to Sex and switch to Male.

## Actual Behavior

`OnboardingSex.tsx:31-34` sets only `{ ...prev, sex: key }`. Female band indices and target body fat silently carry across sexes (male band 2 = `25–39` push-ups; `23%` female goal vs lean male target).

## Expected Behavior

Reset sex-dependent fields when `key !== prev.sex`.

## User Impact

Silent corrupted strength band, trouser size, and body-fat targets if a user corrects their sex selection.

---
Back to [TRACKER.md](./TRACKER.md)
