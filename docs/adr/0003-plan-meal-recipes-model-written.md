# 0003 — Plan meal recipes are written by the model, once per meal, for everyone

Status: accepted (2026-12-06)

## Context

A meal plan said what to eat ("Moong dal & roti: moong dal 200 g, roti
80 g") but not how to make it. Users in India cook at home, and a plan they
can't cook from is one they don't follow. Recipes needed to:

- fit the plan's exact portions for one person, not a family-sized recipe;
- respect the diet strictly (Jain: no onion, garlic or root vegetables) and
  the user's allergies;
- work with the kitchen the user has (many homes have no oven; some have
  only induction or a microwave);
- be readable in the app's language (Hindi as well as English).

Plans are made by the deterministic rules engine
(`.scratch/deterministic-plans/`), so the same meal at about the same
portions comes up for many users.

## Decision

1. **The model writes recipes; the rules engine keeps choosing meals.**
   `POST /v1/plans/meal/recipe` takes one plan meal (name, foods, grams),
   the diet, allergies, the user's kitchen appliances and the language, and
   returns prep and cook minutes, raw ingredients with amounts, steps and up
   to 3 tips (`MealRecipe` in `shared/api.ts`). The prompt is
   `mealRecipePrompt` in `server/src/ai/prompts.ts`.
2. **A recipe carries no nutrient numbers.** The meal's calories, macros and
   micronutrients still come from the plan's foods, which come from food
   tables (ADR 0002). The recipe's ingredient amounts ("1 tsp oil") are
   instructions, not logged values.
3. **One recipe per meal, shared by every user.** The server caches recipes
   in the lookup cache (`services/cache.ts`) for 30 days, keyed by language,
   diet, allergies, appliances and the foods with grams rounded to 10 g
   (`mealRecipeCacheKey` in `server/src/plans/mealRecipe.ts`). Only a cache
   miss calls the model and counts against the per-user `aiLimit`. Bump
   `RECIPE_VERSION` when the prompt or shape changes.
4. **The app keeps recipes it has fetched** (`lib/mealPlan/mealRecipes.ts`,
   the 60 most recent, MMKV key `meal_recipes`), so a meal opened again
   needs no request and works offline. It is device-local and not synced.
5. **The kitchen is part of the profile.** `ProfileData.kitchenAppliances`
   (`KITCHEN_APPLIANCES` in `shared/domain.ts`) is asked in the plan
   generator and can be changed on the recipe screen. Unset means an
   ordinary Indian kitchen (gas stove, pressure cooker, mixer grinder).
   Pots, a kadai, a tawa and hand tools are always assumed.
6. **A reply without steps is refused** (`503 ai_unavailable`), never shown.
   With the model down, the recipe screen offers a retry. There is no rules
   fallback.

## Consequences

- Recipes need a connection the first time a meal is opened, and a model
  key on the server. Plans themselves still don't.
- Model cost grows with distinct meals, not with users: the rules engine
  repeats meals, and the cache absorbs the repeats.
- Recipes are not deterministic. Two kitchens or languages get different
  text for the same meal, and a recipe written after a cache expiry may
  differ from the one before. The plan's numbers don't change.
- The app labels recipes as written by AI and asks the user to check labels
  for allergens, because the model can still make mistakes.
- The rules engine doesn't read the kitchen yet, so a microwave-only kitchen
  can still be planned a dish that needs a hob. The recipe then cooks it with
  what is listed. See TODO.md.
