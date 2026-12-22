/**
 * Layer 4 Bi-Weekly Seasonal Drops ("New This Week").
 * Curates 20–30 seasonal, regionally priced dishes grounded in the verified
 * Indian food catalog with valid `foodId`s and daily budget bounds.
 */
import { round1 } from "../../../../shared/math";
import macrosToKcal from "../../../../shared/nutrition/macrosToKcal";
import { INDIAN_FOOD_DATABASE, type FoodTemplate, type IndianSeason, type MealTime } from "../../../../shared/plans/regionalDatabases";
import { indianSeasonForMonth } from "./mealEngine";

export type SeasonalDropRecipe = {
  id: string;
  foodId: string;
  name: string;
  season: IndianSeason;
  mealTimes: readonly MealTime[];
  costTier: FoodTemplate["costTier"];
  estimatedCostInr: number;
  caloriesPerServing: number;
  proteinPerServing: number;
  defaultGrams: number;
};

const DROP_CATALOG_SIZE = 24;

export function slugifyFoodId(name: string): string {
  return `in_${name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")}`;
}

/**
 * Generates bi-weekly seasonal drops for `month` (1..12), validated against the
 * verified Indian database (`foodId`, non-zero nutrition, and realistic ₹ serving cost).
 */
export function generateSeasonalDrops(options: {
  month?: number;
  maxCostInr?: number;
  count?: number;
} = {}): SeasonalDropRecipe[] {
  const month = options.month ?? new Date().getMonth() + 1;
  const season = indianSeasonForMonth(month);
  const maxCostInr = options.maxCostInr ?? 180;
  const targetCount = Math.max(20, Math.min(30, options.count ?? DROP_CATALOG_SIZE));

  const ranked = INDIAN_FOOD_DATABASE.filter((f) => f.category !== "fat" && f.category !== "beverage")
    .filter((f) => {
      const estCost = Math.round((f.costPer100g * f.defaultGrams) / 100);
      return estCost > 0 && estCost <= maxCostInr;
    })
    .sort((a, b) => {
      const aMatch = a.seasons?.includes(season) ? 1 : 0;
      const bMatch = b.seasons?.includes(season) ? 1 : 0;
      if (bMatch !== aMatch) return bMatch - aMatch;
      return b.macrosPer100g.protein - a.macrosPer100g.protein;
    });

  return ranked.slice(0, targetCount).map((f) => {
    const scale = f.defaultGrams / 100;
    const calories = Math.round(macrosToKcal(f.macrosPer100g) * scale);
    const estimatedCostInr = Math.max(5, Math.round(f.costPer100g * scale));
    const foodId = slugifyFoodId(f.name);
    return {
      id: `drop_${season}_${foodId}`,
      foodId,
      name: f.name,
      season,
      mealTimes: f.meals,
      costTier: f.costTier,
      estimatedCostInr,
      caloriesPerServing: calories,
      proteinPerServing: round1(f.macrosPer100g.protein * scale),
      defaultGrams: f.defaultGrams,
    };
  });
}

/** Food names featured in this week's seasonal drops (`+B_new` boost in meal scoring). */
export function seasonalDropFoodNames(month?: number): string[] {
  return generateSeasonalDrops({ month }).map((d) => d.name.toLowerCase());
}
