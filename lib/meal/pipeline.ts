import { resolveNutrients } from "../nutrition/nutrientCache";
import type { Food, MacroNutrients } from "../db/types";
import type { MealItemInput } from "../db/repositories/mealRepository";
import getFoodMacros from "../food/getFoodMacros";
import getFoodMicros from "../food/getFoodMicros";
import getFoodNutrients from "../food/getFoodNutrients";
import computeHealthScore from "../nutrition/computeHealthScore";
import type { DetectedItem } from "./parseDescription";
import expandEntry, { entryGrams } from "./expandEntry";
import type { CatalogEntry } from "../vision/foodCatalog";

/**
 * Resolves detected items into meal items with full nutrient data.
 *
 * Nutrients come from the server-backed cache: first lookup fetches from the
 * server and persists locally, subsequent lookups are instant and offline.
 */

export type { DetectedItem, DetectedMeal } from "./parseDescription";

export function buildMealItemInput(food: Food, grams: number): MealItemInput {
  const healthScore =
    food.healthScore ?? computeHealthScore(food.nutrients, food.macroNutrients);
  const withScore: Food = { ...food, healthScore };

  return {
    foodIdentity: food.identity,
    name: food.name,
    grams,
    macrosPer100g: getFoodMacros(withScore),
    microsPer100g: getFoodMicros(withScore),
    nutrientsPer100g: getFoodNutrients(withScore),
  };
}

async function resolveFood(name: string): Promise<Food | null> {
  return resolveNutrients(name);
}

export async function detectedItemsToMealItems(
  detectedItems: DetectedItem[]
): Promise<MealItemInput[]> {
  const items: MealItemInput[] = [];
  for (const item of detectedItems) {
    const food = await resolveFood(item.name);
    if (food) items.push(buildMealItemInput(food, item.grams));
  }
  return items;
}

export async function resolveEntryToMealItems(
  entry: CatalogEntry,
  grams?: number
): Promise<MealItemInput[]> {
  return detectedItemsToMealItems(expandEntry(entry, grams ?? entryGrams(entry)));
}

export function offProductToFood(
  barcode: string,
  product: { name: string; nutriments: Record<string, unknown> },
  macroNutrients: MacroNutrients,
  nutrients: Food["nutrients"]
): Food {
  return {
    identity: { source: "off", id: barcode },
    name: { en: product.name },
    macroNutrients,
    nutrients,
  };
}
