import type { DietPlanMeal, DietPlanMealFood } from "@/shared/plans";
import { round1 } from "@/shared/math";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";

/**
 * The day counts as on target inside this share of its calories: the same
 * range the meal engine plans in (`TOLERANCE.kcal`). Inside it, nothing moves.
 */
const REBALANCE_RANGE = 0.07;
/** The least and most a meal's portions are scaled to: a dinner stays a dinner. */
export const MIN_SCALE = 0.6;
export const MAX_SCALE = 1.25;

/**
 * Today's plan after every log: what's eaten (planned or not) and what's
 * skipped leave the meals still ahead to make up the rest of the day's
 * calories. A heavy lunch makes dinner lighter; a skipped breakfast makes the
 * rest a little bigger. Only when the day would land outside its range, and
 * only within MIN_SCALE-MAX_SCALE, so it bends and never lurches. Worked out
 * fresh from the logs each time, never saved: the plan itself stays as made.
 *
 * `isAhead(i)`: whether meal `i` is still to eat (neither eaten nor skipped).
 */
export function rebalanceDay(params: {
  meals: readonly DietPlanMeal[];
  isAhead: (index: number) => boolean;
  /** Everything logged today, in kcal: planned meals ticked off and anything else eaten. */
  eatenKcal: number;
  targetKcal: number;
}): { meals: DietPlanMeal[]; scale: number } {
  const { meals, isAhead, eatenKcal, targetKcal } = params;
  const unchanged = { meals: [...meals], scale: 1 };
  const ahead = meals.flatMap((_, i) => (isAhead(i) ? [i] : []));
  const plannedAhead = ahead.reduce((sum, i) => sum + meals[i].totalCalories, 0);
  if (targetKcal <= 0 || plannedAhead <= 0) return unchanged;
  // Already on course: life is a range, not a number.
  if (Math.abs(eatenKcal + plannedAhead - targetKcal) <= targetKcal * REBALANCE_RANGE) return unchanged;

  const wanted = (targetKcal - eatenKcal) / plannedAhead;
  const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, wanted));
  const aheadSet = new Set(ahead);
  return {
    meals: meals.map((meal, i) => (aheadSet.has(i) ? scaleMeal(meal, scale) : meal)),
    scale,
  };
}

/** Grams a portion is rounded to, as the engine does. */
const STEP_G = 5;

/** A meal with every portion scaled, and its totals with it. */
export function scaleMeal(meal: DietPlanMeal, scale: number): DietPlanMeal {
  const foods = meal.foods.map((food) => scaleFood(food, scale));
  const sum = (pick: (f: DietPlanMealFood) => number) => round1(foods.reduce((s, f) => s + pick(f), 0));
  const totalMacros = { protein: sum((f) => f.macros.protein), carbs: sum((f) => f.macros.carbs), fat: sum((f) => f.macros.fat) };
  const hasFiber = foods.some((f) => f.fiber !== undefined);
  return {
    ...meal,
    foods,
    totalMacros,
    totalCalories: Math.round(foods.reduce((s, f) => s + (f.calories ?? macrosToKcal(f.macros)), 0)),
    ...(hasFiber ? { fiber: sum((f) => f.fiber ?? 0) } : {}),
  };
}

function scaleFood(food: DietPlanMealFood, scale: number): DietPlanMealFood {
  const grams = Math.max(STEP_G, Math.round((food.grams * scale) / STEP_G) * STEP_G);
  const k = food.grams > 0 ? grams / food.grams : 1;
  const macros = { protein: round1(food.macros.protein * k), carbs: round1(food.macros.carbs * k), fat: round1(food.macros.fat * k) };
  return {
    ...food,
    grams,
    macros,
    calories: Math.round((food.calories ?? macrosToKcal(food.macros)) * k),
    ...(food.fiber !== undefined ? { fiber: round1(food.fiber * k) } : {}),
  };
}
