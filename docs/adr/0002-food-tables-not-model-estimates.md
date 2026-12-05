# 0002 — Nutrients come from food composition tables; the model only identifies

Status: accepted (2026-12-06)

## Context

Meal logging resolved food names against a bundled USDA FDC database. When
nothing matched, the server asked the model for protein, carbs and fat per
100 g and used those numbers. For Indian food, the main market, this went
badly. Of 50 common Indian foods:

- 10 had no FDC match and were logged with model-guessed macros (no vitamins,
  minerals or amino acids at all);
- about 12 matched the wrong food by word overlap (toor dal → chocolate
  pudding, chole → mayonnaise, paneer → Swiss cheese, roti → tortilla);
- 38 of the 40 matches had no amino acid data (FDC Survey foods carry none).

## Decision

1. **The model identifies foods and estimates quantity. It never gives
   nutrient numbers.** The model-estimate fallback is removed. A food no
   table has is returned as `unmatched` and shown on the meal, not guessed.
2. **Indian food composition tables come first**, in one bundled database
   (`server/data/food/india-foods.json`, built by `npm run india-foods:build`):
   - IFCT 2017 (ICMR-NIN): 542 lab-analysed Indian foods, with amino acids;
   - INDB (2024): 1014 standard Indian recipes computed from IFCT with yield
     and retention factors. Its recipes' amino acids are worked out from their
     IFCT ingredients (USDA SR Legacy stand-ins for UK/US ingredients), and
     its deep-fried recipes are corrected to count absorbed oil only.
3. **Resolution is deterministic**, in this order: a food id the photo model
   picked from the Indian food list, a reviewed alias (`aliases.ts`), the
   Indian name matcher (Hindi/English and spelling normalisation, set
   inclusion), FDC pins, FDC ranked search. The same input always gives the
   same food.
4. **For photos, the model picks from a closed list** (the Indian database's
   ids and names, with piece weights such as "1 idli = 25 g"), so the food
   is the table's own entry. For countable foods it reports pieces, and the
   server converts them with the table's piece weight.

## Consequences

- Indian foods log with lab or recipe-computed values for vitamins, minerals
  and amino acids, and wrong-food matches for common dishes are gone.
- Some foods now log as unmatched rather than with a plausible-looking guess.
  That is intended: a missing number is visible, a wrong one isn't.
- The photo prompt is larger (about 1,300 list lines). Gemini handles it,
  and the list is static, so it can be cached.
- IFCT and INDB have their own terms (see `server/scripts/india-foods/README.md`).
  Check them before a commercial launch.
- INDB's per-100 g values follow its own weight basis (its dosa is weighed
  near-dry), so countable foods must use INDB's piece weights, not generic
  portion guesses. Bowl servings in INDB vary too much and aren't used.
- The rule holds for text the model writes elsewhere. Plan meal recipes
  (ADR 0003) are model-written, but they carry no nutrient numbers: a plan
  meal's values still come from its foods.
