# ISSUE-0049: Shopping list ticks never reset for Week 2 or Week 3 on the same plan

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0049` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Both |
| **Area** | `lib/mealPlan/shoppingChecked.ts`, `app/app/(mealPlan)/shopping.tsx`, `lib/mealPlan/useShoppingList.ts` |
| **Days** | Day 8 (Week 2) and Day 15 (Week 3) |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

`shoppingChecked.ts` keys checked grocery items solely by `plan.id` with no week bucket, so rolling over to Week 2/3 on the same plan keeps Week 1's groceries stuck under "Ticked".

## Steps to Reproduce

1. Tick off items in Shopping list during Week 1.
2. Open Shopping list in Week 2 (without regenerating the meal plan).

## Actual Behavior

`shoppingChecked.ts:13-20` checks only `checked?.planId === planIdOf(plan)`, while `useShoppingList` displays a rolling fresh date range (`"26 Dec to 1 Jan"`).

## Expected Behavior

Include the week start date (or rolling week bucket) in the persisted key so each week starts fresh.

## User Impact

Users opening their Week 2 or Week 3 grocery list see last week's items already crossed off.

---
Back to [TRACKER.md](./TRACKER.md)
