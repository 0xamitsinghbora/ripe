# 05 — Meal engine: names from chosen foods, more archetypes

Status: ready-for-agent
Blocked by: 04
Spec: ../spec.md §D2 steps 2 and 8

## What

- Add `nameTemplate` rendering. Strip the parenthetical from food names
  (reuse the logic in `nameFromFoods`).
- Replace the fixed slot names with templates, e.g.
  "{main_protein} & {carb_base} Thali".
- Add 2–5 more archetypes per cuisine and meal type for variety.

## Done when

- An invariant test checks that every food mentioned in a meal name is in
  that meal.
- `planReport` shows at least 3 distinct meal names per cuisine and meal
  type across variants 0–5.
