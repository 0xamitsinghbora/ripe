import { useCallback, useEffect, useState } from "react";
import * as api from "@/lib/api/client";
import { ApiRequestError, type ApiFailure } from "@/lib/api/errors";
import { createTimedCache } from "@/lib/storage/mmkv";
import type { MealRecipe, MealRecipeRequest } from "@/shared/api";
import type { ProfileData } from "@/shared/domain";
import type { DietaryPreference, DietPlanMeal } from "@/shared/plans";

/**
 * Recipes for plan meals, kept on the device so a meal opened twice (or
 * offline) needs no second request. Keyed by everything the request holds
 * (foods at about their portions, diet, allergies, kitchen): the
 * server shares one recipe more widely and scales it, but the device keeps
 * what it was served. Only the most recent MAX_RECIPES are kept.
 */
const MAX_RECIPES = 60;
const cache = createTimedCache<MealRecipe>("meal_recipes", MAX_RECIPES);

function mealRecipeKey(request: MealRecipeRequest): string {
  const foods = request.meal.foods
    .map((f) => `${f.name.trim().toLowerCase()}:${Math.round(f.grams / 10) * 10}`)
    .sort()
    .join("|");
  return [
    request.dietaryPreference,
    [...request.allergies].sort().join(","),
    [...(request.appliances ?? [])].sort().join(","),
    foods,
  ].join("~");
}

/** What to ask for to get the recipe of one planned meal. */
export function mealRecipeRequest(
  meal: DietPlanMeal,
  diet: DietaryPreference,
  allergies: readonly string[] | undefined,
  appliances: ProfileData["kitchenAppliances"],
): MealRecipeRequest {
  return {
    meal: {
      name: meal.name,
      mealType: meal.mealType,
      foods: meal.foods.map((food) => ({ name: food.name, grams: food.grams })),
    },
    dietaryPreference: diet,
    allergies: (allergies ?? []).filter((name) => name !== "none"),
    ...(appliances?.length ? { appliances } : {}),
  };
}

/** Keeps a recipe the user already has (a craving put in the plan), so it isn't written again. */
export function rememberMealRecipe(request: MealRecipeRequest, recipe: MealRecipe): void {
  cache.set(mealRecipeKey(request), recipe);
}

export function resetMealRecipes(): void {
  cache.clear();
}

type RecipeLoad =
  | { state: "loading" }
  | { state: "error"; code?: ApiFailure; message?: string }
  | { state: "done"; recipe: MealRecipe };

/**
 * The recipe for a plan meal: from the device when it has it, else from the
 * server. Pass a memoized `request`: a new one is a new recipe to look up.
 */
export function useMealRecipe(request: MealRecipeRequest): { load: RecipeLoad; retry: () => void } {
  const [load, setLoad] = useState<RecipeLoad>(() => {
    const saved = cache.get(mealRecipeKey(request));
    return saved ? { state: "done", recipe: saved } : { state: "loading" };
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const key = mealRecipeKey(request);
    const saved = cache.get(key);
    if (saved) {
      setLoad({ state: "done", recipe: saved });
      return;
    }
    let cancelled = false;
    setLoad({ state: "loading" });
    api
      .getMealRecipe(request)
      .then((recipe) => {
        cache.set(key, recipe);
        if (!cancelled) setLoad({ state: "done", recipe });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiRequestError) {
          setLoad({ state: "error", code: error.code, message: error.message });
        } else {
          setLoad({ state: "error" });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [request, attempt]);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);
  return { load, retry };
}
