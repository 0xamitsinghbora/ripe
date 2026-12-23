# ISSUE-0137 — Meal Swap sheet shows unscaled base calories instead of scaled day portion

- **Severity:** Medium
- **Persona & Day:** Male User – Day 1 (`2026-12-23`)
- **Branch:** `fix/issue-0137`

## Steps to Reproduce
1. Log a dinner meal first (e.g. `2 eggs and 2 whole wheat toast`, `326 kcal`).
2. Generate a meal plan (`Food → Make my plan`).
3. Note Breakfast (`Oats Khichdi, Hung Curd and Guava`) is scaled up to `606 kcal` (`27 g protein`) on both the Food tab and the Recipe detail screen.
4. Tap the Swap icon on Breakfast.

## Expected vs. Actual Behavior
- **Expected:** The Swap sheet header reflects the meal's displayed scaled calories/protein (`606 kcal · 27 g protein`) or clearly labels base portion size.
- **Actual:** The Swap sheet header shows `Breakfast · 518 kcal · 24 g protein` (unscaled base), contradicting the Food tab and Recipe screen right behind it.

## Evidence
- `a_d01_mealplan.png`: `Breakfast · 606 kcal · 20 min`
- `a_d01_recipe.png`: `606 kcal · 27 g protein · 99 g carbs · 11 g fat`
- `a_d01_swap.png`: `Breakfast · 518 kcal · 24 g protein`

## Suspected Root Cause
The swap sheet header reads the unscaled `PlannedMeal` values rather than the day-scaled portion displayed on the Food tab and Recipe screen.
