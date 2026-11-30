# 08 — Workout engine: split table, day templates, slot filling

Status: ready-for-agent
Blocked by: 07
Spec: ../spec.md §D3 "Split table", "Day templates", "Filling slots"

## What

- A split lookup for 1–7 days × level. Map `weeklyWorkouts` as `0-2` → 2,
  `3-5` → 4, `6+` → 6.
- Pattern-slot day templates, with balanced upper days in the 4-day split
  (this fixes the current `PUSH_DAY`-as-"Upper Volume" bug).
- Slot filling: filter on equipment and level, score, then a seeded top-3
  pick. A repeated day type (A/B) uses a different exercise per pattern when
  one exists.

## Done when

- The 4-day plan has a horizontal and a vertical pull on both upper days.
- Days 1, 6 and 7 produce plans.
- A bodyweight-only plan contains only bodyweight exercises.
