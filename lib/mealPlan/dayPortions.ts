import type { MacroNutrients, Meal } from "@/shared/domain";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import type { DietPlan, DietPlanMeal, PlanDayLog } from "@/shared/plans";
import { dayKey, planMealCoverage, planMealKey, type PlanMealCoverageEntry } from "./planDay";
import { rebalanceDay, scaleMeal } from "./rebalance";

type LoggedMeal = Pick<Meal, "id" | "status" | "createdAt" | "totalMacros"> & Partial<Pick<Meal, "mealType" | "name">>;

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

/** Meals logged as `done` on the given local calendar day. */
export function mealsLoggedOnDay<M extends LoggedMeal>(logged: readonly M[], date: Date): M[] {
  const key = dayKey(date);
  return logged.filter((m) => m.status === "done" && dayKey(new Date(m.createdAt)) === key);
}

/**
 * Today's planned meals with the portions to eat now (see rebalanceDay); one
 * that's eaten (or covered by a self-logged meal of the same slot) keeps the
 * calories it was logged with. Today, Food and the recipe all read this, so a
 * meal shows, and logs, the same calories everywhere.
 */
export function todayPortions(params: {
  meals: readonly DietPlanMeal[];
  log: PlanDayLog;
  logged: readonly LoggedMeal[];
  targets: MacroNutrients;
  today: Date;
}): { meals: DietPlanMeal[]; scale: number } {
  const { meals, log, logged, targets, today } = params;
  const loggedToday = mealsLoggedOnDay(logged, today);
  const coverage = planMealCoverage(meals, log, loggedToday);
  const portions = rebalanceDay({
    meals,
    isAhead: (index) => !coverage.has(planMealKey(meals[index], index)),
    eatenKcal: loggedToday.reduce((sum, m) => sum + (m.totalMacros?.calories ?? 0), 0),
    targetKcal: Math.round(macrosToKcal(targets)),
  });
  return {
    ...portions,
    meals: portions.meals.map((meal, index) => asLogged(meal, coverage.get(planMealKey(meal, index)))),
  };
}

/** An eaten meal as it was logged, which may be a smaller or bigger portion than planned. */
function asLogged(meal: DietPlanMeal, entry: PlanMealCoverageEntry<LoggedMeal> | undefined): DietPlanMeal {
  if (entry?.status !== "eaten" || !entry.meal || meal.totalCalories <= 0) return meal;
  const kcal = entry.meal.totalMacros?.calories ?? 0;
  if (kcal <= 0 || Math.round(kcal) === Math.round(meal.totalCalories)) return meal;
  return { ...scaleMeal(meal, kcal / meal.totalCalories), totalCalories: Math.round(kcal) };
}

export type PlanDayReconciliation = {
  /** kcal already logged today (0 on non-today days). */
  loggedKcal: number;
  /** kcal of planned meals still open (not eaten, skipped, or covered). */
  leftKcal: number;
  /** loggedKcal + leftKcal: always matches what the header shows. */
  totalKcal: number;
  /** Daily calorie target. */
  targetKcal: number;
  /** Protein from logged meals + remaining open planned meals. */
  proteinG: number;
};

/**
 * Reconciles the Food tab header total with what is already logged and what
 * remains in the plan so `totalKcal === loggedKcal + leftKcal` everywhere.
 */
export function reconcilePlanDay(params: {
  isToday: boolean;
  meals: readonly DietPlanMeal[];
  coverage: Map<string, PlanMealCoverageEntry<LoggedMeal>>;
  loggedToday: readonly LoggedMeal[];
  targetKcal: number;
}): PlanDayReconciliation {
  const { isToday, meals, coverage, loggedToday, targetKcal } = params;
  if (!isToday) {
    const leftKcal = Math.round(meals.reduce((sum, m) => sum + m.totalCalories, 0));
    const proteinG = Math.round(meals.reduce((sum, m) => sum + (m.totalMacros?.protein ?? 0), 0));
    return { loggedKcal: 0, leftKcal, totalKcal: leftKcal, targetKcal, proteinG };
  }
  const open = meals.filter((meal, index) => !coverage.has(planMealKey(meal, index)));
  const leftKcal = Math.round(open.reduce((sum, m) => sum + m.totalCalories, 0));
  const loggedKcal = Math.round(loggedToday.reduce((sum, m) => sum + (m.totalMacros?.calories ?? 0), 0));
  const proteinG = Math.round(
    loggedToday.reduce((sum, m) => sum + (m.totalMacros?.protein ?? 0), 0) +
      open.reduce((sum, m) => sum + (m.totalMacros?.protein ?? 0), 0),
  );
  return {
    loggedKcal,
    leftKcal,
    totalKcal: loggedKcal + leftKcal,
    targetKcal,
    proteinG,
  };
}

/** How much of the planned portion `shown` is: 0.75 for three quarters, 1 for all of it. */
export function portionOf(planned: DietPlanMeal, shown: DietPlanMeal): number {
  return planned.totalCalories > 0 ? shown.totalCalories / planned.totalCalories : 1;
}
