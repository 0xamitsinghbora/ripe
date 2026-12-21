import type { MealPlanRequest, MealSwapRequest } from "@/shared/api";
import { round1 } from "@/shared/math";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import type { DietPlan, DietPlanMeal, DietPlanMealFood, PlanDayMeals } from "@/shared/plans";

function normalizeList(items: readonly string[] | undefined): Set<string> {
  return new Set(
    (items ?? [])
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.length > 0 && item !== "none"),
  );
}

/** Scales a planned food item proportionally and recalculates its macros and calories. */
export function scaleFood(food: DietPlanMealFood, scale: number): DietPlanMealFood {
  const grams = Math.max(5, Math.round((food.grams * scale) / 5) * 5);
  const k = food.grams > 0 ? grams / food.grams : 1;
  const macros = {
    protein: round1(food.macros.protein * k),
    carbs: round1(food.macros.carbs * k),
    fat: round1(food.macros.fat * k),
  };
  return {
    ...food,
    grams,
    macros,
    calories: Math.round((food.calories ?? macrosToKcal(food.macros)) * k),
    ...(food.fiber !== undefined ? { fiber: round1(food.fiber * k) } : {}),
  };
}

/**
 * Returns true only when `cached` safely satisfies the requested diet and
 * allergy restrictions (and is not being asked to stand in for a fasting day).
 */
export function isCachedPlanCompatible(
  cached: DietPlan,
  request: Pick<MealPlanRequest, "dietaryPreference" | "allergies" | "fast">,
): boolean {
  if (request.fast === "fasting") return false;
  if (cached.days.length === 0) return false;
  if (cached.dietaryPreference !== request.dietaryPreference) return false;
  const cachedAllergies = normalizeList(cached.allergies);
  const requestedAllergies = normalizeList(request.allergies);
  for (const allergy of requestedAllergies) {
    if (!cachedAllergies.has(allergy)) return false;
  }
  return true;
}

/** Same compatibility check for offline meal swaps drawn from the cached plan. */
export function isCachedSwapCompatible(
  cached: DietPlan,
  request: Pick<MealSwapRequest, "dietaryPreference" | "allergies">,
): boolean {
  return isCachedPlanCompatible(cached, {
    dietaryPreference: request.dietaryPreference,
    allergies: request.allergies,
  });
}

function scalePlanDay(day: PlanDayMeals, scale: number, newId: () => string): PlanDayMeals {
  const meals = day.meals.map((meal) => {
    const foods = meal.foods.map((f) => scaleFood(f, scale));
    const sum = (pick: (f: DietPlanMealFood) => number) => round1(foods.reduce((s, f) => s + pick(f), 0));
    return {
      ...meal,
      id: newId(),
      foods,
      totalMacros: {
        protein: sum((f) => f.macros.protein),
        carbs: sum((f) => f.macros.carbs),
        fat: sum((f) => f.macros.fat),
      },
      totalCalories: Math.round(foods.reduce((s, f) => s + (f.calories ?? macrosToKcal(f.macros)), 0)),
    };
  });
  const sumDay = (pick: (m: DietPlanMeal) => number) => round1(meals.reduce((s, m) => s + pick(m), 0));
  return {
    meals,
    totalMacros: {
      protein: sumDay((m) => m.totalMacros?.protein ?? 0),
      carbs: sumDay((m) => m.totalMacros?.carbs ?? 0),
      fat: sumDay((m) => m.totalMacros?.fat ?? 0),
    },
    totalCalories: Math.round(meals.reduce((s, m) => s + m.totalCalories, 0)),
  };
}

/** Scales a compatible cached meal plan to a new calorie target while preserving day metadata and fastingDay. */
export function scaleCachedMealPlan(
  cached: DietPlan,
  request: MealPlanRequest,
  newId: () => string,
  now = Date.now(),
): DietPlan {
  const targetKcal = Math.max(1000, Math.round(request.targetCalories ?? 2000));
  const baseKcal = cached.days[0]?.totalCalories || targetKcal;
  const scale = Math.max(0.6, Math.min(1.6, targetKcal / baseKcal));
  const days = (request.days === 1 ? cached.days.slice(0, 1) : cached.days).map((day) => ({
    ...day,
    ...scalePlanDay(day, scale, newId),
  }));
  return {
    ...cached,
    id: newId(),
    createdAt: now,
    days,
    ...(cached.fastingDay ? { fastingDay: scalePlanDay(cached.fastingDay, scale, newId) } : {}),
    notes: "Offline estimate scaled from your saved plan. Reconnect to generate a fresh personalized plan.",
  };
}
