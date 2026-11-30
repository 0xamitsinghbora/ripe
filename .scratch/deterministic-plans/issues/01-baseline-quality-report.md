# 01 — Baseline quality report for the current engines

Status: ready-for-agent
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
