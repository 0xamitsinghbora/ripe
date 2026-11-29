import { addDays, format, startOfDay } from "date-fns";
import type { MacroNutrients } from "@/shared/domain";
import type { DietPlan, DietPlanMeal, PlanDayLog } from "@/shared/plans";

/** Which of the plan's two days a date gets. */
export type PlanDayKind = "main" | "veg";

export type PlanDay = {
  kind: PlanDayKind;
  meals: DietPlanMeal[];
  totalCalories: number;
  totalMacros: MacroNutrients;
};

/** Local calendar day, the key day logs are stored under. */
export function dayKey(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function isMeatDay(plan: DietPlan, date: Date): boolean {
  return !plan.meatDays || !plan.vegDay || plan.meatDays.includes(date.getDay());
}

/** The meals planned for `date`: the vegetarian day on days without meat. */
export function planDayFor(plan: DietPlan, date: Date): PlanDay {
  if (isMeatDay(plan, date) || !plan.vegDay) {
    return { kind: "main", meals: plan.meals, totalCalories: plan.totalCalories, totalMacros: plan.totalMacros };
  }
  return { kind: "veg", ...plan.vegDay };
}

/** A stable key for a planned meal, for logs and list keys. */
export function planMealKey(meal: DietPlanMeal, index: number): string {
  return meal.id ?? `meal-${index}`;
}

/** The plan with one meal of one day replaced, totals recomputed. */
export function replacePlanMeal(plan: DietPlan, kind: PlanDayKind, index: number, meal: DietPlanMeal): DietPlan {
  const day = kind === "veg" && plan.vegDay ? plan.vegDay : plan;
  const meals = day.meals.map((m, i) => (i === index ? meal : m));
  const totals = sumMeals(meals);
  if (kind === "veg" && plan.vegDay) {
    return { ...plan, vegDay: { meals, ...totals } };
  }
  return { ...plan, meals, ...totals };
}

function sumMeals(meals: DietPlanMeal[]): { totalCalories: number; totalMacros: MacroNutrients } {
  let calories = 0;
  const macros = { protein: 0, fat: 0, carbs: 0 };
  for (const meal of meals) {
    calories += meal.totalCalories;
    for (const food of meal.foods) {
      macros.protein += food.macros.protein;
      macros.fat += food.macros.fat;
      macros.carbs += food.macros.carbs;
    }
  }
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    totalCalories: Math.round(calories),
    totalMacros: { protein: round(macros.protein), fat: round(macros.fat), carbs: round(macros.carbs) },
  };
}

export type Consistency = {
  /** Planned meals eaten over planned meals, 0–100. */
  percent: number;
  eaten: number;
  skipped: number;
  planned: number;
  /** Days counted: the last seven, or fewer for a newer plan. */
  days: number;
};

/**
 * How closely the plan was followed over the last seven days, today
 * included. Days before the plan existed don't count against it, and today
 * only counts meals already marked, so the morning doesn't read as failure.
 */
export function weeklyConsistency(
  plan: DietPlan,
  getDay: (key: string) => PlanDayLog,
  now = new Date()
): Consistency {
  const today = startOfDay(now);
  const planStart = plan.createdAt ? startOfDay(new Date(plan.createdAt)) : today;
  let eaten = 0;
  let skipped = 0;
  let planned = 0;
  let days = 0;

  for (let back = 6; back >= 0; back--) {
    const date = addDays(today, -back);
    if (date < planStart) continue;
    days++;
    const log = getDay(dayKey(date));
    const statuses = Object.values(log).filter((s) => s !== undefined);
    const dayEaten = statuses.filter((s) => s.status === "eaten").length;
    eaten += dayEaten;
    skipped += statuses.length - dayEaten;
    planned += back === 0 ? statuses.length : planDayFor(plan, date).meals.length;
  }

  return {
    percent: planned > 0 ? Math.round((eaten / planned) * 100) : 0,
    eaten,
    skipped,
    planned,
    days,
  };
}
