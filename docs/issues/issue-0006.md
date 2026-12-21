# ISSUE-0006: Bizarre meal combo & budget-tier mismatch in generated non-veg meal plan

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0006` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Male |
| **Area** | Meal Plan generator (`POST /v1/plans/meal`) |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

On `All of India` + `Balanced ₹7,500/mo`, Dinner combined Bengali fish curry + South Indian sambar + oats khichdi, and the solo shopping list had 67 items.

## Steps to Reproduce

1. Generate a male meal plan choosing `Non-veg`, `All of India`, and `Balanced · ₹7,500 / mo`.

## Actual Behavior

- Step 4 states fish is added in `Flexible · ₹15,000+ / mo`, yet Dinner on `Balanced` was **`"Macher Jhol & Sambar with Oats Khichdi"`**.
- Lunch was **`"Sprouts Chaat with Curd Rice & Palak Sabzi"`** — three unrelated dishes combined into one meal.
- `Prep tonight` referenced **`Low-Fat Hung Curd`** even though Hung Curd did not appear in any listed meal name.
- Shopping list contained **`67 items left`** for 1 person for 1 week.

## Expected Behavior

- Keep dishes within a single meal slot culturally and culinarily coherent (avoid mixing Bengali fish curry + sambar + oats khichdi).
- Honor budget-tier ingredient descriptions (or update the copy on Step 4 if fish is allowed on Balanced).
- Keep prep-night labels tied clearly to the meal that uses them, and reuse overlapping ingredients to keep solo grocery lists manageable.

## User Impact

Generated plans feel robotic/inedible to real Indian users and discourage following the meal plan.

---
Back to [TRACKER.md](./TRACKER.md)
