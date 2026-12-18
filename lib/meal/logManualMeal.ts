import { AMINO_KEYS, estimateAmino } from "@/shared/nutrition/estimateAminoAcids";
import { emptyNutrients } from "@/shared/nutrition/nutrientShape";
import {
  logCompletedMeal,
  type MealItemInput,
} from "../db/repositories/mealRepository";
import generateId from "../db/id";
import type { Macros, MealType, Micros } from "@/shared/domain";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import { recordMealLoggedEvent } from "./trackMeal";

type ManualMealInput = {
  /** Meal slot; optional. */
  mealType?: MealType;
  /** Display name of the meal or ingredient. */
  name: string;
  /** Total calories. When undefined, derived from the macros. */
  calories?: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Optional micronutrients. */
  fiber?: number;
  sugar?: number;
  /** Sodium in milligrams. */
  sodium?: number;
};

/**
 * Clamps a hand-entered figure to a usable number. Missing, non-finite (a
 * half-typed field parses to NaN) and negative values all become 0.
 */
function toNonNegative(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, value);
}

/**
 * Builds a single meal item from hand-entered nutrition.
 *
 * Manual entries carry no source food to re-look-up, so the typed values are
 * the whole truth. They're stored as the per-100g figures at `grams: 100` — the
 * repository's totals recompute at `grams / 100`, i.e. a factor of 1, so the
 * meal totals equal exactly what the user typed. Editing the portion later on
 * the meal-item screen then scales those figures like any other item.
 */
function buildManualMealItem(input: ManualMealInput): MealItemInput {
  const protein = toNonNegative(input.protein);
  const carbs = toNonNegative(input.carbs);
  const fat = toNonNegative(input.fat);
  const fiber = toNonNegative(input.fiber);
  const sugar = toNonNegative(input.sugar);
  const sodium = toNonNegative(input.sodium);

  const calories =
    input.calories != null && input.calories > 0
      ? input.calories
      : macrosToKcal({ protein, fat, carbs });

  const macros: Macros = { calories, protein, fat, carbs };
  const micros: Micros = { score: 0, fiber, sugar, sodium };

  const nutrients = emptyNutrients();
  nutrients.carbs.total = carbs;
  nutrients.carbs.net = Math.max(0, carbs - fiber);
  nutrients.carbs.fiber = fiber;
  nutrients.carbs.sugar = sugar;
  nutrients.fats.total = fat;
  nutrients.protein.total = protein;
  for (const key of AMINO_KEYS) {
    nutrients.protein[key] = estimateAmino(key, protein);
  }
  nutrients.minerals.sodium = sodium;

  return {
    foodIdentity: { source: "manual", id: generateId() },
    name: input.name,
    grams: 100,
    macrosPer100g: macros,
    microsPer100g: micros,
    nutrientsPer100g: nutrients,
  };
}

/**
 * Logs a fully hand-entered meal and returns its id.
 * No network lookup involved.
 */
export function logManualMeal(input: ManualMealInput): string {
  const name = input.name.trim() || "Meal";
  const mealId = logCompletedMeal({
    name,
    mealType: input.mealType,
    items: [buildManualMealItem({ ...input, name })],
  });
  recordMealLoggedEvent(mealId, "manual");
  return mealId;
}
