# ISSUE-0031: `computeMacroTargets` floors fat against raw body weight instead of `referenceWeight`

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0031` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | Both (especially heavier female users at 1,200 kcal floor and PCOS users) |
| **Area** | `shared/nutrition/computeMacroTargets.ts` |
| **Days** | Days 1–21 |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

`fatMinG` multiplies `minFatPerKg` by raw body weight instead of `referenceWeight`, forcing 51–63% fat calories and near-keto carb targets (32–67 g/day) for heavier users.

## Steps to Reproduce

1. Compute targets via `computeMacroTargets` for a 120 kg female (45% BF, 1,200 kcal cut) or 130 kg male (40% BF, 1,600 kcal cut).

## Actual Behavior

In `shared/nutrition/computeMacroTargets.ts:28-51`:
- `const fatMinG = Math.max(minFatPerKg * weight, Math.ceil((calorieTarget * FAT_FLOOR_PERCENT) / 9));`
- Verified outputs:
  - 120 kg female, 45% BF, 1,200 kcal → **`fat: 84 g (63%)`, `protein: 79 g` (below target), `carbs: 32 g`**
  - 100 kg female, 42% BF, 1,200 kcal → **`fat: 70 g (53%)`, `carbs: 34 g`**
  - 130 kg male, 40% BF, 1,600 kcal → **`fat: 91 g (51%)`, `carbs: 67 g`**
  - 120 kg female, 45% BF, 1,400 kcal + PCOS → **`fat: 84 g (54%)`, `carbs: 38 g`**

## Expected Behavior

Dose minimum fat off `referenceWeight` (matching `computeProteinTarget.ts:78-81`) or cap fat share so carbs remain sustainable for Indian dal/roti/rice diets and PCOS guidance.

## User Impact

Heavier users receive unrealistic near-keto macro targets from Day 1, and protein can be pushed below its deficit target.

---
Back to [TRACKER.md](./TRACKER.md)
