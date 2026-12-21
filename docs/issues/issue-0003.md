# ISSUE-0003: Meal plan misses daily targets silently and Food day header doesn't reconcile with meal sums

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0003` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | Both |
| **Area** | Meal Plan engine & Food tab (`POST /v1/plans/meal`, `app/(tabs)/diet`) |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

`POST /v1/plans/meal` logs `plan_quality_miss` yet returns 200, and the Food tab day header does not match either the daily target or the sum of displayed meals.

## Steps to Reproduce

1. Complete onboarding (target `2,081 kcal` male, `1,800 kcal` female).
2. Log one meal (`922 kcal` Dinner for male; `345 kcal` Dinner for female).
3. Open `Food` → `Make my plan` and finish all 4 steps.

## Actual Behavior

- **Server log (Male):** `POST /v1/plans/meal` returned HTTP `200` while logging `{"event":"plan_quality_miss","kind":"meal","violations":["day is 1919 kcal, target 2081","carbs 245 g, target 297 g"]}`.
- **Food tab (Male):** Header says **`Today · 1,948 kcal`**, while the 4 shown meals sum to **`1,209 kcal`** (`342 + 403 + 127 + 337`). Dinner (`337 kcal`) is still displayed even though Dinner (`922 kcal`) was already logged.
- **Food tab (Female):** Header says **`Today · 1,708 kcal`**, while the 4 shown meals sum to **`1,477 kcal`** (`391 + 483 + 152 + 451`), and `1,477 + 345 logged = 1,822 kcal`.

## Expected Behavior

- Day header, logged meals, remaining planned meals, and daily target should reconcile mathematically and be clearly labeled (e.g., *Planned*, *Target*, *Left*).
- Already-logged meal slots should be marked or replaced rather than stacked silently with shrunk duplicate slots.
- Tighten meal-plan solver tolerance or surface a note when the solver misses target macros significantly.

## User Impact

Users see three different calorie numbers across Today, Food header, and the meal list sum, creating immediate math distrust.

---
Back to [TRACKER.md](./TRACKER.md)
