# ISSUE-0036: Offline meal plan fallback violates allergies, fasting rules, and diet changes

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0036` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | Both (users with allergies, vegan, Jain, or fasting days) |
| **Area** | `lib/mealPlan/planSource.ts` |
| **Days** | Any day generated offline (Day 1, Day 8, Day 15, or fasting days) |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

`basicOfflineMealPlan` ignores allergies, fasting flags, and updated dietary preferences, yet stamps the requested `dietaryPreference` and `allergies` onto the returned plan.

## Steps to Reproduce

1. Generate a meal plan offline (no cached plan, or after changing allergies/diet, or with `fast: "fasting"`).

## Actual Behavior

In `lib/mealPlan/planSource.ts:34-129`:
- With a cached plan and `request.fast !== "fasting"`, scales the old plan without checking if `dietaryPreference` or `allergies` changed, drops `nutrition`/`veg` flags from `days`, and leaves `fastingDay` unscaled.
- Without a cached plan or when `fast === "fasting"`, returns hardcoded **Rolled Oats**, **Plain Curd**, **Paneer/Tofu**, and **Whole Wheat Roti** regardless of dairy/soy/gluten allergies or fasting. Vegan title stays `"Paneer / Tofu & Roti"`.

## Expected Behavior

Filter/reject offline cached reuse when diet/allergies differ, block allergen/non-fasting fallback templates, or surface an explicit offline error instead of stamping invalid dietary labels onto unsafe meals.

## User Impact

Dietary safety & trust risk: users with allergies or religious fasts can be shown meals containing allergens or breaking their fast labeled as safe.

---
Back to [TRACKER.md](./TRACKER.md)
