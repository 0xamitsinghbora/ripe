# ISSUE-0128: Duplicated `nutrientsPer100g` bloat in `meal_items` (58% of sync) & uncached `useMealDayBuckets`

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0128` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Long-term daily trackers (Day 365 → Day 1,000+) |
| **Area** | `lib/db/repositories/mealRepository.ts`, `lib/nutrition/useMealDayBuckets.ts` |
| **Found** | 2026-12-23 (Day-1,000 client scaling benchmark) |

## Summary

Every `MealItem` stores a full duplicate `nutrientsPer100g` snapshot, making `meal_items` **`3.68 MB` out of `6.38 MB` (58%)** of the Day-1,000 sync payload. Meanwhile, `useMealDayBuckets` (`lib/nutrition/useMealDayBuckets.ts:14-45`) recomputes `date-fns` `format(done.createdAt, "yyyy-MM-dd")` over every historical meal on every update.

## Actual Behavior

- `meal_items` JSON size at Day 1,000 (11,000 items): **`3.68 MB`**.
- `useMealDayBuckets` (Desktop V8): Day 1 `0.21 ms` → Day 30 `1.01 ms` → Day 100 `3.41 ms` → Day 365 **`11.54 ms`** → Day 1,000 **`36.51 ms`** (~150–300 ms in Hermes).

## Expected Behavior

- Deduplicated nutrient metadata and O(1) incremental daily bucketing.

## Suggested Fix

1. Normalize `nutrientsPer100g` into a deduplicated dictionary keyed by `foodIdentity` (or archive full micronutrient snapshots past 90 days).
2. Switch `useMealDayBuckets` from `date-fns` `format()` to integer day keys (`dayOf`) with incremental caching.

## Impact

Inflates MMKV storage, JSON parse/stringify time, and cloud sync bandwidth by >50%.

---
Back to [TRACKER.md](./TRACKER.md)