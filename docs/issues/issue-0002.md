# ISSUE-0002: Onboarding waist measurement is dropped / overwritten on Profile & Measurements

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0002` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | Both |
| **Area** | Onboarding → Profile / Measurements (`OnboardingWaist`, `ProfileQuickLog`, `settings/tape`) |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

Waist entered during onboarding (`34 in` male, `27 in` female) is not reflected on Profile or Measurements; the app shows `Add tape` or a height/weight guess off by >10 cm.

## Steps to Reproduce

1. **Male:** Enter `34 in` (`~86 cm`) on the onboarding Waist step, complete onboarding, open `You` tab, and tap `Waist` (`Add tape`).
2. **Female:** Enter `27 in` (`~69 cm`) on the onboarding Waist step, complete onboarding, open `You` → `Progress` → `Measurements`.

## Actual Behavior

- **Male:** Profile `Waist` quick-log card shows **`Add tape`**, and opening `Add measurements` defaults the Waist picker to **`97 cm`**.
- **Female:** `Measurements` displays **`Waist: 79 cm est.`** with the caption *"A guess from your height and weight. A tape makes your plan more accurate."* — off by **>10 cm** from the `27 in` (`68.6 cm`) she just entered.

## Expected Behavior

- Persist and display the user's onboarding waist value (converted to their chosen unit system), or clearly label it as a jeans-waist estimate while showing the actual value they entered.
- Pre-populate the `Add measurements` picker from the saved onboarding waist instead of falling back to an unrelated guess.

## User Impact

Users feel their onboarding input was immediately lost, and body-fat / plan accuracy suffers from discarding real input.

---
Back to [TRACKER.md](./TRACKER.md)
