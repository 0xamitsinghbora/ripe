# ISSUE-0037: Household shared-pot diet picks `"vegan"` over `"jain"`

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0037` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | Both (Indian households pairing Vegan + Jain) |
| **Area** | `shared/plans/household.ts`, `lib/mealPlan/shoppingList.ts` |
| **Days** | Days 1–21 |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

`DIET_STRICTNESS` ranks `vegan: 4` above `jain: 3`, so `sharedBaseDiet("vegan", "jain")` returns `"vegan"` and marks Jain-forbidden ingredients (onion, garlic, root vegetables) as safe for a single shared pot.

## Steps to Reproduce

1. Pair a `vegan` user with a `jain` partner in Household settings.
2. Call `sharedBaseDiet("vegan", "jain")` / view the shared cook brief and scaled shopping list.

## Actual Behavior

In `shared/plans/household.ts:11-50, 89-95`:
- `DIET_STRICTNESS = { vegan: 4, jain: 3, vegetarian: 2, eggetarian: 1, none: 0 }`
- `isSharedPotFood(food.name, "vegan", combinedAllergies)` returns `true` for onion/garlic/root veg.

## Expected Behavior

Use the true intersection of vegan and Jain rules (neither animal/dairy products nor onion/garlic/root vegetables) instead of picking one enum by linear strictness rank.

## User Impact

Cook brief and shopping list direct the household to prepare Jain-forbidden foods for a Jain partner.

---
Back to [TRACKER.md](./TRACKER.md)
