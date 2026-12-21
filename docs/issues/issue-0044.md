# ISSUE-0044: `"2 idli and 1 bowl sambar"` logs as `Idli · 1.5 pcs` & `Vitamin D · 348 IU (58%)`

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0044` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Both (especially South Indian users) |
| **Area** | INDB food database (`indb:ASC144`, `indb:ASC167`), `/v1/analyze/text` |
| **Days** | Days 1–21 |
| **Found** | 2026-12-21 (Live Android device `MealDetail` + `Nutrients` + Live API) |

## Summary

Logging `"2 idli and 1 bowl sambar"` returns `Idli: 50 g (72 kcal)` — displayed as **`1.5 pcs`** on the phone — and reports **`Vitamin D: 348 IU (58% of the day)`** from plain steamed rice/dal idli and sambar.

## Steps to Reproduce

1. Type `"2 idli and 1 bowl sambar"` in the Capture bar and send.
2. Tap `Idli with Sambar` → check item row and tap `Nutrients`.

## Actual Behavior

- **Live API (`8ms`):**
  - `"2 idli and 1 bowl sambar"` → `Idli`: `50 g` (`72 kcal`, `vitamins.d: 33.6 IU/100g`), `Sambar`: `250 g` (`273 kcal`, `vitamins.d: 132.3 IU/100g` = `331 IU/bowl`, higher than `Boiled Eggs` at `90.8 IU/100g`).
  - `"1 idli and 1 bowl sambar"` → `Idli`: `25 g` (`36 kcal`).
- **Live device (`MealDetail` & `Nutrients`):**
  - Displays **`Idli, 1.5 pcs, 72 kcal`**.
  - Displays **`Vitamin D, 348 IU, 58% of the day`**.

## Expected Behavior

Fix idli unit weight (~40–50 g per single idli so `2 idli` ≈ `80–100 g` and displays `2 pcs`), and audit INDB Vitamin D mapping/units for plant-based dishes (`ASC144`, `ASC167`, and sibling INDB rows).

## User Impact

Undercounts everyday South Indian breakfast calories by ~50–100 kcal and shows wildly inflated Vitamin D intake, eroding trust in nutrition tracking.

---
Back to [TRACKER.md](./TRACKER.md)
