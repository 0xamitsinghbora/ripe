# ISSUE-0119: Monolithic `meals`/`meal_items` MMKV arrays & 10+ unshared hooks (Day-1,000 cliff)

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0119` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Long-term daily trackers (Day 100 → Day 1,000+) |
| **Area** | `lib/db/repositories/mealRepository.ts`, `lib/db/hooks.ts`, `app/app/(tabs)/index.tsx` |
| **Found** | 2026-12-23 (Day-1 → Day-1,000 client scaling benchmark) |

## Summary

All logged meals and meal items live in two monolithic JSON arrays in MMKV (`meals` and `meal_items`). Every write in `logCompletedMeal()` triggers **5× `JSON.parse(meals)` + 4× `JSON.stringify(meals)` + 2× `JSON.parse(meal_items)` + 1× `JSON.stringify(meal_items)`**, and `Today` mounts **~10 independent `useAllMeals()` + ~3 `useAllMealItems()`** subscribers with zero shared parsed cache.

## Actual Behavior

Desktop V8 median timings (**Hermes on mid-range Android is ~4–8× slower**):

| Day | Meals | Items | `meals` JSON | `meal_items` JSON | `logCompletedMeal()` amp | `Today` mount amp |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 4 | 13 | <0.01 MB | <0.01 MB | 0.09 ms | 0.08 ms |
| 30 | 105 | 330 | 0.04 MB | 0.11 MB | 2.70 ms | 3.43 ms |
| 100 | 350 | 1,100 | 0.12 MB | 0.37 MB | 12.22 ms | 11.30 ms |
| 365 | 1,278 | 4,017 | 0.44 MB | 1.34 MB | **49.51 ms** | **57.52 ms** |
| **1,000** | **3,500** | **11,000** | **1.20 MB** | **3.68 MB** | **120.44 ms** | **150.59 ms** |

## Expected Behavior

- Constant-time daily reads/writes regardless of account age, with a single shared parsed snapshot across all mounted hooks.

## Suggested Fix

1. Share one module-level parsed cache via `useSyncExternalStore` in `lib/db/hooks.ts`.
2. Batch `logCompletedMeal()` (`mealRepository.ts:129-139`) into 1 read + 1 write.
3. Long-term: shard `meals` / `meal_items` by month (`meals_YYYY-MM`) or move logs to `expo-sqlite` indexed by `createdAt`.

## Impact

At Day 1,000 on Hermes, logging a single meal or switching to `Today` projects to **~0.5–1.2 second JS-thread freezes**.

---
Back to [TRACKER.md](./TRACKER.md)