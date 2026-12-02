# 03 — Meal engine: candidate filtering and scoring

Status: resolved
Blocked by: 02
Spec: ../spec.md §D2 steps 2–4

## What

- Add the `MealArchetype` type, and convert each existing slot spec in
  `getMealSlotsForCulinary` into one archetype per cuisine, `mealType` and
  meal count. Keep the same categories and fractions, so output stays close
  to v1.
- Role pools come from `isFoodAllowed` plus a category check. Never fall back
  to "all foods": an empty optional role is dropped, and an empty required
  role skips to the next archetype.
- Kosher meat and dairy separation, applied while filtering, not as a repair
  afterwards.
- Scoring with `budgetFit` (all three tiers), `goalFit`, `repeatPenalty` and
  `avoid`. Weights live in one exported constant.
- A seeded top-3 weighted pick.

## Done when

- Unit tests:
  - a kosher meal never contains both meat and dairy;
  - an empty category never pulls a food from another category;
  - the budget tier changes picks for `moderate` and `premium`.
- Portions may still use the v1 sizing until ticket 04 lands.

## Comments

2026-12-03 — `engine/mealArchetypes.ts` and `engine/mealEngine.ts`.

- Archetypes are generated from 13 shared "shapes" (3 per meal type, 4 snacks),
  each with a name template per cuisine: 75 archetypes. Role categories are
  ordered by preference, so omnivores lean to meat, vegetarians to dairy and
  vegans to legumes, without per-diet archetypes.
- Extra role filters the spec didn't have: breakfast proteins exclude meat (and
  fish outside East Asian); snack fats exclude cooking oil; lunch and dinner
  mains need ≥ 6 g protein/100 g (buttermilk was becoming a dinner main).
- Archetype choice is two-pass: first only archetypes that need no repeated
  food, then repeats allowed when the pools are too small.
- Kosher meat/dairy separation is a filter during filling; `avoid` is a −100
  score (picked only when nothing else fits) rather than −∞.
- Tests in `server/test/mealEngine.test.ts`: kosher, empty category (no "any
  food" fallback; every food's category is checked against its role across the
  whole matrix), budget tiers.
- Budget: averaged over 10 variants, budget < premium in every cuisine and
  moderate's picks differ from both. Moderate vs premium is close in Latin
  American (one premium food in its list); a stronger weight made Middle
  Eastern non-monotonic and added macro misses, so it stays at 0.8.
