# ISSUE-0129: `POST /v1/analyze/label` searches FDC on raw 120-char nutrition paragraphs (6.7× slower)

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0129` |
| **Status** | `open` |
| **Priority** | **P3** |
| **Persona** | Users scanning/pasting raw nutrition labels |
| **Area** | `server/src/services/foods.ts` |
| **Found** | 2026-12-23 (Real Docker `ripe-api` baseline benchmark) |

## Summary

`analyzeLabel()` (`server/src/services/foods.ts:669-679`) passes the entire raw `label` string straight into `detectedForName(label)`, triggering full FDC candidate search and ranking on dozens of non-food numeric/unit tokens.

## Actual Behavior

- Short food name (`"Grilled Chicken Breast"`): **`3.96 ms` avg**, `247.7 RPS`
- 120-char nutrition paragraph: **`26.64 ms` avg**, p95 **`33.09 ms`**, `37.4 RPS` (**6.7× slower**)

## Expected Behavior

- OCR/nutrition-facts boilerplate is stripped or bounded before FDC search.

## Suggested Fix

Strip numeric/unit nutrition clauses or cap search token count before calling `detectedForName()`.

## Impact

Unnecessary synchronous CPU load on long label text inputs.

---
Back to [TRACKER.md](./TRACKER.md)