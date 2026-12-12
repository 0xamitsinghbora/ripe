import type { Macros, MealItemInput, MealType } from "../types";
import { storage } from "../../storage/mmkv";
import generateId from "../id";
import { track } from "../../analytics/events";
import buildPlanMealItemInput from "@/shared/nutrition/buildPlanMealItemInput";
import type { MealRecipe, RecipeCatalogSource } from "@/shared/api";
import type { DietPlanMeal } from "@/shared/plans";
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
  /** The plan meal it was saved from (`planMealSignature`), so it isn't saved twice. */
  sourcePlanMeal?: string;
  catalogId?: string;
  source?: RecipeCatalogSource;
  averageRating?: number;
  ratingCount?: number;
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

/** A plan meal's dish and portions, the same across days and plan regenerations. */
export function planMealSignature(meal: DietPlanMeal): string {
  return meal.foods.map((f) => `${f.name.toLowerCase()}:${Math.round(f.grams)}`).sort().join("|");
}

export function getRecipeSavedFromPlan(meal: DietPlanMeal): Recipe | null {
  const signature = planMealSignature(meal);
  return readRecipes().find((r) => r.sourcePlanMeal === signature) ?? null;
}

/**
 * Saves a planned meal as a recipe at its planned portion. Returns the recipe
 * (the existing one if this meal was saved before), or null when it has no foods.
 */
export function savePlanMealAsRecipe(meal: DietPlanMeal): Recipe | null {
  const saved = getRecipeSavedFromPlan(meal);
  if (saved) return saved;
  if (meal.foods.length === 0) return null;
  const items = meal.foods.map((food) => buildPlanMealItemInput(food, generateId()));
  const now = Date.now();
  const recipe: Recipe = {
    id: generateId(),
    name: meal.name.trim() || meal.foods.map((f) => f.name).join(", "),
    mealType: meal.mealType,
    items,
    totalMacros: totalsOf(items),
    timesLogged: 0,
    sourcePlanMeal: planMealSignature(meal),
    createdAt: now,
    updatedAt: now,
  };
  writeRecipes([...readRecipes(), recipe]);
  track("recipe_saved");
  return recipe;
}

/**
 * Saves an imported or craving-generated catalog recipe (after 1-tap Confirm Ingredients) (ISS-083).
 */
export function saveCatalogRecipe(
  catalog: MealRecipe & { id: string; name: string },
  mealType?: MealType,
): Recipe {
  const existing = readRecipes().find((r) => r.catalogId === catalog.id);
  if (existing) return existing;
  const count = Math.max(1, catalog.ingredients.length);
  const pPerItem = Math.round(((catalog.nutrition?.macros.protein ?? 15) / count) * 10) / 10;
  const cPerItem = Math.round(((catalog.nutrition?.macros.carbs ?? 35) / count) * 10) / 10;
  const fPerItem = Math.round(((catalog.nutrition?.macros.fat ?? 10) / count) * 10) / 10;
  const items: MealItemInput[] = catalog.ingredients.map((ing) =>
    buildPlanMealItemInput(
      { name: ing.name, grams: 100, macros: { protein: pPerItem, carbs: cPerItem, fat: fPerItem } },
      ing.foodId ?? generateId(),
    ),
  );
  const now = Date.now();
  const recipe: Recipe = {
    id: generateId(),
    name: catalog.name,
    mealType,
    items,
    totalMacros: totalsOf(items),
    timesLogged: 0,
    catalogId: catalog.id,
    source: catalog.source,
    averageRating: catalog.averageRating,
    ratingCount: catalog.ratingCount,
    createdAt: now,
    updatedAt: now,
  };
  writeRecipes([...readRecipes(), recipe]);
  track("recipe_saved");
  return recipe;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** A saved recipe as a plan meal, to swap into a plan slot (one serving). */
export function recipeToPlanMeal(recipe: Recipe): DietPlanMeal {
  const foods = recipe.items.map((item) => {
    const factor = item.grams / 100;
    const fiber = item.microsPer100g.fiber as number | undefined;
    return {
      name: item.name.en,
      grams: Math.round(item.grams),
      calories: Math.round(item.macrosPer100g.calories * factor),
      macros: {
        protein: round1(item.macrosPer100g.protein * factor),
        carbs: round1(item.macrosPer100g.carbs * factor),
        fat: round1(item.macrosPer100g.fat * factor),
      },
      ...(typeof fiber === "number" ? { fiber: round1(fiber * factor) } : {}),
    };
  });
  return {
    id: `recipe:${recipe.id}`,
    name: recipe.name,
    mealType: recipe.mealType === "snack" || recipe.mealType === "breakfast" || recipe.mealType === "lunch" || recipe.mealType === "dinner" ? recipe.mealType : undefined,
    foods,
    totalCalories: Math.round(recipe.totalMacros.calories),
    totalMacros: {
      protein: round1(recipe.totalMacros.protein),
      carbs: round1(recipe.totalMacros.carbs),
      fat: round1(recipe.totalMacros.fat),
    },
  };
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
