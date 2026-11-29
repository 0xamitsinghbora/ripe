import type { Macros, MealItemInput, MealType } from "../types";
import { storage } from "../../storage/mmkv";
import generateId from "../id";
import { track } from "../../analytics/events";
import {
  createMeal,
  getMealWithItems,
  replaceMealItems,
  updateMeal,
} from "./mealRepository";

/**
 * Meals saved to log again in one tap ("my dal", "office lunch"). Stored as a
 * JSON array under `recipes` (synced as `recipes`). A recipe keeps its own
 * copy of the items, so editing or deleting the meal it came from leaves it
 * alone.
 */

export const RECIPES_KEY = "recipes";

export type Recipe = {
  id: string;
  name: string;
  mealType?: MealType;
  /** The items at one serving, as they were in the meal it was saved from. */
  items: MealItemInput[];
  /** Totals of `items`, so lists don't recompute them. */
  totalMacros: Macros;
  timesLogged: number;
  lastLoggedAt?: number;
  /** The logged meal it was saved from, so it isn't saved twice. */
  sourceMealId?: string;
  createdAt: number;
  updatedAt: number;
};

function readRecipes(): Recipe[] {
  const raw = storage.getString(RECIPES_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as Recipe[];
  } catch {
    return [];
  }
}

function writeRecipes(recipes: Recipe[]): void {
  storage.set(RECIPES_KEY, JSON.stringify(recipes));
}

function totalsOf(items: MealItemInput[]): Macros {
  const total: Macros = { calories: 0, protein: 0, fat: 0, carbs: 0 };
  for (const item of items) {
    const factor = item.grams / 100;
    total.calories += item.macrosPer100g.calories * factor;
    total.protein += item.macrosPer100g.protein * factor;
    total.fat += item.macrosPer100g.fat * factor;
    total.carbs += item.macrosPer100g.carbs * factor;
  }
  return total;
}

/** Most recently logged (or saved) first. */
export function sortRecipes(recipes: Recipe[]): Recipe[] {
  return [...recipes].sort(
    (a, b) =>
      (b.lastLoggedAt ?? b.createdAt) - (a.lastLoggedAt ?? a.createdAt) || b.timesLogged - a.timesLogged
  );
}

export function getRecipeSavedFrom(mealId: string): Recipe | null {
  return readRecipes().find((r) => r.sourceMealId === mealId) ?? null;
}

/**
 * Saves a logged meal as a recipe, at one serving. Returns the recipe (the
 * existing one if this meal was saved before), or null when the meal has
 * nothing in it.
 */
export function saveMealAsRecipe(mealId: string, name?: string): Recipe | null {
  const saved = getRecipeSavedFrom(mealId);
  if (saved) return saved;
  const found = getMealWithItems(mealId);
  if (!found || found.mealItems.length === 0) return null;
  const { meal, mealItems } = found;
  const servings = meal.servings ?? 1;

  const items: MealItemInput[] = mealItems.map(({ id: _id, mealId: _mealId, ...item }) => ({
    ...item,
    grams: Math.round((item.grams / servings) * 10) / 10,
  }));
  const now = Date.now();
  const recipe: Recipe = {
    id: generateId(),
    name: (name ?? meal.name ?? "").trim() || mealItems.map((i) => i.name.en).join(", "),
    mealType: meal.mealType,
    items,
    totalMacros: totalsOf(items),
    timesLogged: 0,
    sourceMealId: mealId,
    createdAt: now,
    updatedAt: now,
  };
  writeRecipes([...readRecipes(), recipe]);
  track("recipe_saved");
  return recipe;
}

/** Logs a recipe as a new meal now and returns the meal's id. */
export function logRecipe(recipeId: string, mealType?: MealType): string {
  const recipes = readRecipes();
  const recipe = recipes.find((r) => r.id === recipeId);
  if (!recipe) throw new Error(`No recipe ${recipeId}`);

  const meal = createMeal({ status: "processing", name: recipe.name, mealType: mealType ?? recipe.mealType });
  replaceMealItems(meal.id, recipe.items);
  updateMeal(meal.id, { status: "done" });
  track("meal_logged", { method: "recipe", item_count: recipe.items.length });

  const now = Date.now();
  writeRecipes(
    recipes.map((r) =>
      r.id === recipeId ? { ...r, timesLogged: r.timesLogged + 1, lastLoggedAt: now, updatedAt: now } : r
    )
  );
  return meal.id;
}

export function renameRecipe(recipeId: string, name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  writeRecipes(readRecipes().map((r) => (r.id === recipeId ? { ...r, name: trimmed, updatedAt: Date.now() } : r)));
}

export function deleteRecipe(recipeId: string): void {
  writeRecipes(readRecipes().filter((r) => r.id !== recipeId));
}

export function resetRecipes(): void {
  storage.delete(RECIPES_KEY);
}
