import { storage } from "../../storage/mmkv";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import {
  createMeal,
  replaceMealItems,
  updateMeal,
  type MealItemInput,
} from "./mealRepository";
import generateId from "../id";
import { track } from "../../analytics/events";
import { getEmptyNutrients } from "@/config/nutrientsConfig";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";

const ACTIVE_MEAL_PLAN_KEY = "active_meal_plan";

export function getActiveMealPlan(): DietPlan | null {
  const raw = storage.getString(ACTIVE_MEAL_PLAN_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DietPlan;
  } catch {
    return null;
  }
}

export function saveActiveMealPlan(plan: DietPlan): void {
  storage.set(ACTIVE_MEAL_PLAN_KEY, JSON.stringify(plan));
}

export function deleteActiveMealPlan(): void {
  storage.delete(ACTIVE_MEAL_PLAN_KEY);
}

/**
 * Converts a DietPlanMeal from the generated plan into a logged user meal
 * in MMKV, making it appear in the day's meals, macros, and history.
 */
export function logDietPlanMeal(meal: DietPlanMeal): string {
  const newMeal = createMeal({
    status: "processing",
    name: meal.name,
    mealType: meal.mealType,
  });

  const itemInputs: MealItemInput[] = meal.foods.map((food) => {
    const protein = food.macros.protein;
    const fat = food.macros.fat;
    const carbs = food.macros.carbs;
    const calories = food.calories ?? macrosToKcal({ protein, fat, carbs });
    const factor = food.grams > 0 ? 100 / food.grams : 1;

    const macrosPer100g = {
      protein: Math.round(protein * factor * 10) / 10,
      fat: Math.round(fat * factor * 10) / 10,
      carbs: Math.round(carbs * factor * 10) / 10,
      calories: Math.round(calories * factor),
    };

    const nutrients = getEmptyNutrients();
    nutrients.carbs.total = macrosPer100g.carbs;
    nutrients.fats.total = macrosPer100g.fat;
    nutrients.protein.total = macrosPer100g.protein;

    return {
      foodIdentity: { source: "manual", id: generateId() },
      name: { en: food.name },
      grams: food.grams,
      macrosPer100g,
      microsPer100g: { score: 0, fiber: 0, sugar: 0, sodium: 0 },
      nutrientsPer100g: nutrients,
    };
  });

  replaceMealItems(newMeal.id, itemInputs);
  updateMeal(newMeal.id, { status: "done" });
  track("meal_logged", { method: "diet_plan", item_count: itemInputs.length });
  return newMeal.id;
}
