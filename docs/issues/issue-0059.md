# ISSUE-0059: `Today` vs `Food` `"kcal left"` mismatch & Male W1 protein shortfall

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0059` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Male (and any user with a rescaled meal plan) |
| **Area** | `Food` tab, `server/src/plans/mealPlan.ts` |
| **Days** | Days 1–7 |
| **Found** | 2026-12-21 (Live Android device + Live API `/v1/plans/meal`) |

## Summary

1. **Live device:** After logging `413 kcal` against target `1,989 kcal`, `Today` displayed **`1,576 kcal left`** while `Food` displayed **`1,553 left · Target 1,989 kcal`** (`1,966` rounded plan total minus `413`).
2. **Live API:** Male Week 1 plan (`target 1850 kcal / 145 g P`) delivered **`1833 kcal / 133 g P`** (`-12 g/day`, `-8.3%` protein shortfall). Female Veg W1 was accurate (`1406 kcal / 93 g P` vs `1400 / 95 g`).

## Expected Behavior

Keep `"left"` consistent with the daily target across tabs (or label the Food number `"left in plan"`), and tighten protein targeting in the non-veg plan solver.

## User Impact

Small arithmetic discrepancy between two main tabs erodes trust; male users miss ~84 g/week of protein.

---
Back to [TRACKER.md](./TRACKER.md)
