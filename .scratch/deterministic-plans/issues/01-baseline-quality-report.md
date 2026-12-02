# 01 — Baseline quality report for the current engines

Status: resolved
Blocked by: none
Spec: ../spec.md §D6.6, "Current state"

## What

Write `server/scripts/planReport.ts`. It runs the D6 meal and workout matrices
against the **current** template and preset engines (`templatesOnly` AI) and
prints the metrics listed in D6.6.

## Why

We need numbers to compare v2 against and to confirm the known problems
listed in the spec (kcal error, repeated foods, the 4-day split imbalance).

## Done when

- `npx tsx server/scripts/planReport.ts` prints a summary table and writes a
  JSON file.
- The baseline output is pasted under `## Comments` in this file.
- No production code changes.

2026-12-03 — `server/scripts/planReport.ts` (`npx tsx scripts/planReport.ts [--out file]`).
The matrices live in `server/test/planMatrix.ts`, shared with the engine tests. It
calls the public generators with a model that always fails, so it measures
whatever rules engine is in place.

Baseline (v1 template engine, before ticket 03):

```
Meal plans (2916 cases)
  kcal error         mean 15.2%, max 98.3%, within ±5%: 28.9%
  protein ≥ 95%      79.5%
  carbs within ±12%  81.4%
  fat within ±12%    24.2%
  repeated foods     79.6% of plans   (all foods, staples included)
  distinct foods     11.0 per plan
  distinct meal names: 1-4 per cuisine and meal type
Workout plans (252 cases; already on the rules engine)
  session minutes    mean 37.5, max 52.2
  weekly sets (mean) chest 9.3, back 11.4, shoulders 12, quads 10.1, hamstrings 8.6, glutes 12
```

After tickets 02-06 (meal engine v1):

```
  kcal error         mean 1.7%, max 13.4%, within ±5%: 98.1%
  protein ≥ 95%      68.8%
  carbs within ±12%  91.0%
  fat within ±12%    82.7%
  repeated foods     27.1% of plans (grains and oil not counted; all forced by small food lists)
  distinct meal names: 5-275 per cuisine and meal type
  p99 time           ~5 ms
```

v1's protein rate looks higher because v1 ignored calories: it hit protein by
overshooting the day (only 29% of days were within ±5% kcal).
