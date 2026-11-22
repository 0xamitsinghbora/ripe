import {
  createMeal,
  replaceMealItems,
  updateMeal,
} from "../db/repositories/mealRepository";
import parseDescription from "./parseDescription";
import { detectedItemsToMealItems } from "./pipeline";
import type { MealType } from "../db/types";
import logError from "../utils/logError";

export type DescriptionMealInput = {
  mealType?: MealType;
  description: string;
  /** Optional calorie override. When set, items are scaled so totals match. */
  calorieOverride?: number;
};

/**
 * Logs a meal from a free-text description of ingredients/foods.
 *
 * Parses the text into items with gram weights, resolves each against the
 * bundled FDC database for full nutrient data, and saves. No network required.
 */
export async function logDescriptionMeal(
  input: DescriptionMealInput
): Promise<string> {
  const { mealName, items: detectedItems } = parseDescription(input.description);
  const name = mealName || "Meal";

  const meal = createMeal({
    status: "processing",
    name,
    mealType: input.mealType,
  });

  try {
    const mealItems = await detectedItemsToMealItems(detectedItems);

    if (mealItems.length === 0) {
      updateMeal(meal.id, { status: "error" });
      throw new Error("Could not identify any foods from the description.");
    }

    if (input.calorieOverride && input.calorieOverride > 0) {
      const totalCalories = mealItems.reduce(
        (sum, item) => sum + (item.macrosPer100g.calories * item.grams) / 100,
        0
      );

      if (totalCalories > 0) {
        const scale = input.calorieOverride / totalCalories;
        for (const item of mealItems) {
          item.grams = Math.round(item.grams * scale);
        }
      }
    }

    replaceMealItems(meal.id, mealItems);
    updateMeal(meal.id, { status: "done", name });
    return meal.id;
  } catch (error) {
    logError("logDescriptionMeal error", error);
    updateMeal(meal.id, { status: "error" });
    throw error;
  }
}
