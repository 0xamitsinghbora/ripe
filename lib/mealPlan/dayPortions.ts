import type { MacroNutrients, Meal } from "@/shared/domain";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import type { DietPlan, DietPlanMeal, PlanDayLog } from "@/shared/plans";
import { dayKey, planMealKey } from "./planDay";
import { rebalanceDay, scaleMeal } from "./rebalance";

type LoggedMeal = Pick<Meal, "id" | "status" | "createdAt" | "totalMacros">;

/** What a day of the plan aims for: the profile's current targets, which follow the weigh-ins, else the plan's own. */
export function planTargets(plan: DietPlan, targets: MacroNutrients & { calories: number }): MacroNutrients {
  return targets.calories > 0 ? targets : (plan.targetMacros ?? targets);
}

/** Whether a planned meal is eaten or skipped. Deleting the logged meal makes it open again. */
export function planMealStatus(log: PlanDayLog, key: string, logged: readonly LoggedMeal[]): "eaten" | "skipped" | undefined {
  const mark = log[key];
  if (mark?.status !== "eaten" || !mark.mealId) return mark?.status;
  return logged.some((m) => m.id === mark.mealId && m.status !== "deleted") ? "eaten" : undefined;
}

/**
 * Today's planned meals with the portions to eat now (see rebalanceDay); one
 * that's eaten keeps the calories it was logged with. Today, Food and the recipe
 * all read this, so a meal shows, and logs, the same calories everywhere.
 */
export function todayPortions(params: {
  meals: readonly DietPlanMeal[];
  log: PlanDayLog;
  logged: readonly LoggedMeal[];
  targets: MacroNutrients;
  today: Date;
}): { meals: DietPlanMeal[]; scale: number } {
  const { meals, log, logged, targets, today } = params;
  const key = dayKey(today);
  const portions = rebalanceDay({
    meals,
    isAhead: (index) => planMealStatus(log, planMealKey(meals[index], index), logged) === undefined,
    eatenKcal: logged
      .filter((m) => m.status === "done" && dayKey(new Date(m.createdAt)) === key)
      .reduce((sum, m) => sum + (m.totalMacros?.calories ?? 0), 0),
    targetKcal: Math.round(macrosToKcal(targets)),
  });
  return { ...portions, meals: portions.meals.map((meal, index) => asLogged(meal, log[planMealKey(meal, index)], logged)) };
}

/** An eaten meal as it was logged, which may be a smaller or bigger portion than planned. */
function asLogged(meal: DietPlanMeal, mark: PlanDayLog[string] | undefined, logged: readonly LoggedMeal[]): DietPlanMeal {
  if (mark?.status !== "eaten" || !mark.mealId || meal.totalCalories <= 0) return meal;
  const kcal = logged.find((m) => m.id === mark.mealId && m.status !== "deleted")?.totalMacros?.calories ?? 0;
  if (kcal <= 0 || Math.round(kcal) === Math.round(meal.totalCalories)) return meal;
  return { ...scaleMeal(meal, kcal / meal.totalCalories), totalCalories: Math.round(kcal) };
}

/** How much of the planned portion `shown` is: 0.75 for three quarters, 1 for all of it. */
export function portionOf(planned: DietPlanMeal, shown: DietPlanMeal): number {
  return planned.totalCalories > 0 ? shown.totalCalories / planned.totalCalories : 1;
}
