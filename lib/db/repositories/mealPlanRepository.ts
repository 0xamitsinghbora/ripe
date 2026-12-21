import { createJsonStore } from "../../storage/mmkv";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import {
  getMeal,
  logCompletedMeal,
  replaceMealItems,
  type MealItemInput,
} from "./mealRepository";
import generateId from "../id";
import * as api from "../../api/client";
import buildPlanMealItemInput, {
  hasMeasuredPlanNutrients,
  mergeFdcNutrientsIntoPlanItem,
} from "@/shared/nutrition/buildPlanMealItemInput";

export const ACTIVE_MEAL_PLAN_KEY = "active_meal_plan";

const store = createJsonStore<DietPlan | null>(ACTIVE_MEAL_PLAN_KEY, null);
export const getActiveMealPlan = store.get;
export const saveActiveMealPlan = (plan: DietPlan): void => {
  store.save(plan);
};
export const deleteActiveMealPlan = store.clear;

async function enrichPlanMealWithFdc(
  mealId: string,
  meal: DietPlanMeal,
  localItems: MealItemInput[]
): Promise<void> {
  const results = await Promise.allSettled(
    meal.foods.map((food) => {
      // Measured plan foods already have every tracked nutrient; a loose text
      // lookup would only replace them with a worse match.
      if (hasMeasuredPlanNutrients(food.name)) return Promise.resolve({ items: [] as MealItemInput[] });
      const cleaned = food.name.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
      const grams = Math.max(1, Math.round(food.grams));
      return api.analyzeText(`${grams}g ${cleaned || food.name}`, undefined, { allowModel: false });
    })
  );

  const current = getMeal(mealId);
  if (!current || current.status === "deleted") return;

  const enriched = localItems.map((localItem, idx) => {
    const res = results[idx];
    if (res.status !== "fulfilled" || res.value.items.length === 0) return localItem;
    return mergeFdcNutrientsIntoPlanItem(localItem, res.value.items);
  });

  if (enriched.some((item, idx) => item !== localItems[idx])) {
    replaceMealItems(mealId, enriched);
  }
}

/**
 * Converts a DietPlanMeal from the generated plan into a logged user meal
 * in MMKV, making it appear in the day's meals, macros, and history.
 */
export function logDietPlanMeal(meal: DietPlanMeal): string {
  const itemInputs: MealItemInput[] = meal.foods.map((food) =>
    buildPlanMealItemInput(food, generateId())
  );
  const mealId = logCompletedMeal({
    name: meal.name,
    mealType: meal.mealType,
    items: itemInputs,
  });
  void enrichPlanMealWithFdc(mealId, meal, itemInputs);
  return mealId;
}
