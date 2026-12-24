import { addScaledMacros, zeroMacros } from "@/shared/nutrition/nutrientShape";
import { round1 } from "@/shared/math";
import type { Macros, MealItemInput, MealType } from "@/shared/domain";
import { readJson, storage, writeJson } from "../../storage/mmkv";
import generateId from "../id";
import buildPlanMealItemInput from "@/shared/nutrition/buildPlanMealItemInput";
import type { RecipeCatalogSource, SavedRecipeCandidate, SharePlatform } from "@/shared/api";
import { catalogPlanMeal, type CatalogRecipe } from "@/lib/mealPlan/catalogMeal";
import type { DietPlanMeal } from "@/shared/plans";
import { recordMealLoggedEvent } from "@/lib/meal/trackMeal";
import {
  getMealWithItems,
  logCompletedMeal,
} from "./mealRepository";

/**
 * Meals saved to log again in one tap ("my dal", "office lunch"). Stored as a
 * JSON array under `recipes`. A recipe keeps its own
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
  sourceUrl?: string;
  sourcePlatform?: SharePlatform;
  cookMinutes?: number;
  dietTags?: string[];
  allergens?: string[];
  includeInDiet?: boolean;
  averageRating?: number;
  ratingCount?: number;
  createdAt: number;
  updatedAt: number;
};

function readRecipes(): Recipe[] {
  return readJson<Recipe[]>(RECIPES_KEY, []);
}

function writeRecipes(recipes: Recipe[]): void {
  writeJson(RECIPES_KEY, recipes);
}

function totalsOf(items: MealItemInput[]): Macros {
  return items.reduce(
    (total, item) => addScaledMacros(total, item.macrosPer100g, item.grams / 100),
    zeroMacros(),
  );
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
    grams: round1(item.grams / servings),
  }));
  const now = Date.now();
  const recipe: Recipe = {
    id: generateId(),
    name: (name ?? meal.name ?? "").trim() || mealItems.map((i) => i.name).join(", "),
    mealType: meal.mealType,
    items,
    totalMacros: totalsOf(items),
    timesLogged: 0,
    sourceMealId: mealId,
    createdAt: now,
    updatedAt: now,
  };
  writeRecipes([...readRecipes(), recipe]);
  return recipe;
}

/** A plan meal's dish and portions, the same across days and plan regenerations. */
export function planMealSignature(meal: DietPlanMeal): string {
  return meal.foods.map((f) => `${f.name.toLowerCase()}:${Math.round(f.grams)}`).sort().join("|");
}

function getRecipeSavedFromPlan(meal: DietPlanMeal): Recipe | null {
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
  return recipe;
}

/**
 * Saves an imported or craving recipe as one dish at one serving, with the
 * nutrition the server worked out. Returns the recipe (the existing one if it
 * was saved before), or null when its nutrition isn't known.
 */
export function saveCatalogRecipe(
  catalog: CatalogRecipe,
  mealType?: MealType,
  meta?: Pick<Recipe, "sourceUrl" | "sourcePlatform" | "cookMinutes" | "dietTags" | "allergens" | "includeInDiet">,
): Recipe | null {
  const existing = readRecipes().find((r) => r.catalogId === catalog.id);
  if (existing) return existing;
  const dish = catalogPlanMeal(catalog, undefined)?.foods[0];
  if (!dish) return null;
  const items = [buildPlanMealItemInput(dish, generateId())];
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
    ...meta,
    includeInDiet: meta?.includeInDiet ?? true,
    averageRating: catalog.averageRating,
    ratingCount: catalog.ratingCount,
    createdAt: now,
    updatedAt: now,
  };
  writeRecipes([...readRecipes(), recipe]);
  return recipe;
}

export function findRecipeBySourceUrl(canonicalUrl: string): Recipe | null {
  return readRecipes().find((r) => r.sourceUrl === canonicalUrl) ?? null;
}

/** Compact candidate payloads for deterministic meal-plan injection (`POST /v1/plans/meal`). */
export function toSavedRecipeCandidates(recipes: readonly Recipe[] = readRecipes()): SavedRecipeCandidate[] {
  return recipes
    .filter((r) => r.includeInDiet !== false && r.totalMacros.calories >= 50 && r.items.length > 0)
    .slice(0, 30)
    .map((r) => {
      const mealTypes: SavedRecipeCandidate["mealTypes"] =
        r.mealType === "breakfast" || r.mealType === "lunch" || r.mealType === "dinner" || r.mealType === "snack"
          ? [r.mealType]
          : ["lunch", "dinner"];
      return {
        id: r.id,
        name: r.name,
        mealTypes,
        calories: Math.round(r.totalMacros.calories),
        protein: round1(r.totalMacros.protein),
        carbs: round1(r.totalMacros.carbs),
        fat: round1(r.totalMacros.fat),
        ...(r.cookMinutes !== undefined ? { cookMinutes: r.cookMinutes } : {}),
        ...(r.dietTags?.length ? { dietTags: r.dietTags } : {}),
        ...(r.allergens?.length ? { allergens: r.allergens } : {}),
        foods: r.items.slice(0, 20).map((item) => {
          const factor = item.grams / 100;
          return {
            name: item.name,
            grams: Math.round(item.grams),
            calories: Math.round(item.macrosPer100g.calories * factor),
            protein: round1(item.macrosPer100g.protein * factor),
            carbs: round1(item.macrosPer100g.carbs * factor),
            fat: round1(item.macrosPer100g.fat * factor),
          };
        }),
      };
    });
}

/** A saved recipe as a plan meal, to swap into a plan slot (one serving). */
export function recipeToPlanMeal(recipe: Recipe): DietPlanMeal {
  const foods = recipe.items.map((item) => {
    const factor = item.grams / 100;
    const fiber = item.microsPer100g.fiber as number | undefined;
    return {
      name: item.name,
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

  const mealId = logCompletedMeal({ name: recipe.name, mealType: mealType ?? recipe.mealType, items: recipe.items });
  recordMealLoggedEvent(mealId, "recipe");
  countRecipeLogged(recipeId);
  return mealId;
}

/** Counts a saved meal as logged, when it went in with other foods. */
export function countRecipeLogged(recipeId: string): void {
  const now = Date.now();
  writeRecipes(
    readRecipes().map((r) =>
      r.id === recipeId ? { ...r, timesLogged: r.timesLogged + 1, lastLoggedAt: now, updatedAt: now } : r
    )
  );
}

/** Deletes a saved meal. Returns what brings it back, or null when it's already gone. */
export function deleteRecipe(recipeId: string): (() => void) | null {
  const removed = readRecipes().find((r) => r.id === recipeId);
  if (!removed) return null;
  writeRecipes(readRecipes().filter((r) => r.id !== recipeId));
  return () => {
    const now = readRecipes();
    if (!now.some((r) => r.id === recipeId)) writeRecipes([...now, removed]);
  };
}

export function resetRecipes(): void {
  storage.delete(RECIPES_KEY);
}
