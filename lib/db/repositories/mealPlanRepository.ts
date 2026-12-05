import { storage } from "../../storage/mmkv";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import {
  createMeal,
  getMeal,
  replaceMealItems,
  updateMeal,
  type MealItemInput,
} from "./mealRepository";
import generateId from "../id";
import { track } from "../../analytics/events";
import * as api from "../../api/client";
import buildPlanMealItemInput, {
  hasMeasuredPlanNutrients,
  mergeFdcNutrientsIntoPlanItem,
} from "@/shared/nutrition/buildPlanMealItemInput";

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
      return api.analyzeText(`${grams}g ${cleaned || food.name}`);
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
  const newMeal = createMeal({
    status: "processing",
    name: meal.name,
    mealType: meal.mealType,
  });

  const itemInputs: MealItemInput[] = meal.foods.map((food) =>
    buildPlanMealItemInput(food, generateId())
  );

  replaceMealItems(newMeal.id, itemInputs);
  updateMeal(newMeal.id, { status: "done" });
  track("meal_logged", { method: "diet_plan", item_count: itemInputs.length });
  void enrichPlanMealWithFdc(newMeal.id, meal, itemInputs);
  return newMeal.id;
}
