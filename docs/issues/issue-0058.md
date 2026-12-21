# ISSUE-0058: Free users locked out of saved `skinConcerns` & `TapeSheet` requires online API

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0058` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Both (female especially impacted by Skin & US Navy hip requirement) |
| **Area** | `app/app/(settings)/skin.tsx`, `components/profile/ProfileSettingsRows.tsx`, `components/body/TapeSheet.tsx` |
| **Days** | Days 1–21 |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

1. Onboarding saves `skinConcerns` for free users and `mealEngine.ts:289` / `coach/persona.ts:159-161` actively apply them, yet `app/app/(settings)/skin.tsx:30-36` hides the entire screen (including Edit/Clear) behind `<ProUpgradeBanner>`.
2. `TapeSheet.tsx:23, 32-47` enables Save for partial legacy profiles (`data.waist !== undefined` without `neck`/`hip`, risking estimated hip/neck being saved as real tape values for females) and blocks saving entirely when offline because it depends on `recalibrateBody`.

## Expected Behavior

Allow free users to view/edit/clear `skinConcerns` saved during onboarding (gating only Pro routine extras if desired). In `TapeSheet`, require actual inputs for all needed sites and support saving locally offline with deferred recalibration.

## User Impact

Free users cannot turn off skin-driven milk/carb nudges they chose in onboarding; offline users cannot log tape measurements.

---
Back to [TRACKER.md](./TRACKER.md)
