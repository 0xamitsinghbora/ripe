import { useCallback, useEffect, useState } from "react";
import * as api from "@/lib/api/client";
import { ApiRequestError, type ApiFailure } from "@/lib/api/errors";
import { storage } from "@/lib/storage/mmkv";
import type { MealRecipe, MealRecipeRequest } from "@/shared/api";

/**
 * Recipes for plan meals, kept on the device so a meal opened twice (or
 * offline) needs no second request. Keyed by everything the request holds
 * (foods at about their portions, diet, allergies, kitchen, language): the
 * server shares one recipe more widely and scales it, but the device keeps
 * what it was served. Only the most recent MAX_RECIPES are kept.
 */
const MEAL_RECIPES_KEY = "meal_recipes";
const MAX_RECIPES = 60;

type Stored = Partial<Record<string, { recipe: MealRecipe; at: number }>>;

export function mealRecipeKey(request: MealRecipeRequest): string {
  const foods = request.meal.foods
    .map((f) => `${f.name.trim().toLowerCase()}:${Math.round(f.grams / 10) * 10}`)
    .sort()
    .join("|");
  return [
    request.language,
    request.dietaryPreference,
    [...request.allergies].sort().join(","),
    [...(request.appliances ?? [])].sort().join(","),
    foods,
  ].join("~");
}

function read(): Stored {
  const raw = storage.getString(MEAL_RECIPES_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Stored;
  } catch {
    return {};
  }
}

function write(key: string, recipe: MealRecipe): void {
  const entries = Object.entries({ ...read(), [key]: { recipe, at: Date.now() } })
    .sort((a, b) => (b[1]?.at ?? 0) - (a[1]?.at ?? 0))
    .slice(0, MAX_RECIPES);
  storage.set(MEAL_RECIPES_KEY, JSON.stringify(Object.fromEntries(entries)));
}

export function resetMealRecipes(): void {
  storage.delete(MEAL_RECIPES_KEY);
}

export type RecipeLoad =
  | { state: "loading" }
  | { state: "error"; code?: ApiFailure; message?: string }
  | { state: "done"; recipe: MealRecipe };

/**
 * The recipe for a plan meal: from the device when it has it, else from the
 * server. Pass a memoized `request`: a new one is a new recipe to look up.
 */
export function useMealRecipe(request: MealRecipeRequest): { load: RecipeLoad; retry: () => void } {
  const [load, setLoad] = useState<RecipeLoad>(() => {
    const saved = read()[mealRecipeKey(request)];
    return saved ? { state: "done", recipe: saved.recipe } : { state: "loading" };
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const key = mealRecipeKey(request);
    const saved = read()[key];
    if (saved) {
      setLoad({ state: "done", recipe: saved.recipe });
      return;
    }
    let cancelled = false;
    setLoad({ state: "loading" });
    api
      .getMealRecipe(request)
      .then((recipe) => {
        write(key, recipe);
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
