import * as api from "../api/client";
import { ApiRequestError } from "../api/errors";
import { createMeal, deleteMeal, replaceMealItems, updateMeal } from "../db/repositories/mealRepository";
import type { MealType } from "@/shared/domain";
import logError from "../utils/logError";
import { personalContext } from "../food/personal";
import { recordLocalAiScan, refreshEntitlementFromServer } from "../pricing/entitlementStore";
import { recordMealLoggedEvent } from "./trackMeal";

type DescriptionMealInput = {
  mealType?: MealType;
  description: string;
  /** Optional calorie override. When set, items are scaled so totals match. */
  calorieOverride?: number;
};

/**
 * Logs a meal from a free-text description ("2 eggs and a slice of toast").
 * The server parses it and resolves each food against the Indian food tables
 * (IFCT, INDB), then USDA FDC.
 */
export async function logDescriptionMeal(input: DescriptionMealInput): Promise<string> {
  const meal = createMeal({ status: "processing", name: "Meal", mealType: input.mealType });

  try {
    const result = await api.analyzeText(input.description, personalContext());
    recordLocalAiScan();
    void refreshEntitlementFromServer().catch(() => undefined);
    const mealItems = result.items;

    if (mealItems.length === 0) {
      updateMeal(meal.id, { status: "error" });
      const missing = result.unmatched ?? [];
      throw new Error(
        missing.length > 0
          ? `Not in our food tables: ${missing.join(", ")}.`
          : "Could not identify any foods from the description."
      );
    }

    if (input.calorieOverride && input.calorieOverride > 0) {
      const totalCalories = mealItems.reduce(
        (sum, item) => sum + (item.macrosPer100g.calories * item.grams) / 100,
        0
      );
      if (totalCalories > 0) {
        const scale = input.calorieOverride / totalCalories;
        for (const item of mealItems) item.grams = Math.round(item.grams * scale);
      }
    }

    replaceMealItems(meal.id, mealItems);
    updateMeal(meal.id, { status: "done", name: result.name, unmatched: result.unmatched ?? [] });
    recordMealLoggedEvent(meal.id, "description");
    return meal.id;
  } catch (error) {
    logError("logDescriptionMeal error", error);
    // Unreachable or rejected before parsing: nothing usable to retry, so remove placeholder row.
    if (
      error instanceof ApiRequestError &&
      (error.code === "offline" ||
        error.code === "timeout" ||
        error.code === "unauthorized" ||
        error.code === "forbidden" ||
        error.code === "rate_limited")
    ) {
      deleteMeal(meal.id);
    } else {
      updateMeal(meal.id, { status: "error" });
    }
    throw error;
  }
}
