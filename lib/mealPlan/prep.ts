import { addDays, startOfDay } from "date-fns";
import { cookSpec, PREP_NIGHTS, type PrepKind } from "@/shared/plans/cookTime";
import type { DietPlan } from "@/shared/plans";
import { planDayFor } from "./planDay";

/** One thing to do in the evening for a meal on a later day. */
type PrepTask = {
  kind: PrepKind;
  /** The plan food it is for. */
  food: string;
  /** The day the food is eaten. */
  date: Date;
  /** The meal it is in. */
  mealType?: string;
};

const PREP_KIND_LABEL: Record<PrepKind, (food: string) => string> = {
  soak: (food) => `Soak ${food}`,
  sprout: (food) => `Soak ${food} to sprout`,
  ferment: (food) => `Ferment the batter for ${food}`,
  set_curd: (food) => `Set curd for ${food}`,
  strain_curd: (food) => `Hang curd for ${food}`,
  marinate: (food) => `Marinate ${food}`,
};

/** Human-readable label for an evening prep task (e.g. "Soak Rajma"). */
export function formatPrepTask(kind: PrepKind, food: string): string {
  return PREP_KIND_LABEL[kind](food);
}

/**
 * What to do on the evening of `date` for the days ahead: soak rajma and
 * ferment batter for tomorrow, put moong to soak two nights before sprouts,
 * set curd. Meals from a mess or tiffin service and reheated leftovers need
 * nothing. Each food once per evening.
 */
export function prepTasksForEvening(plan: DietPlan, date: Date): PrepTask[] {
  const evening = startOfDay(date);
  const tasks: PrepTask[] = [];
  const seen = new Set<string>();
  for (const nights of [1, 2] as const) {
    const day = addDays(evening, nights);
    for (const meal of planDayFor(plan, day).meals) {
      if (meal.cook === "mess" || meal.cook === "tiffin") {
        // Only what goes in the box from home.
        for (const food of meal.foods.filter((f) => f.carry)) add(food.name, meal.mealType, day, nights);
        continue;
      }
      for (const food of meal.foods) if (!food.leftover) add(food.name, meal.mealType, day, nights);
    }
  }
  return tasks;

  function add(name: string, mealType: string | undefined, day: Date, nights: 1 | 2) {
    const prep = cookSpec({ name, category: "veg" }).prep;
    if (!prep || PREP_NIGHTS[prep] !== nights) return;
    const key = `${prep}:${name}`;
    if (seen.has(key)) return;
    seen.add(key);
    tasks.push({ kind: prep, food: name, date: day, mealType });
  }
}

/** The evenings of the next week, from `from`, with their prep: the weekly prep list. */
export function weekPrep(plan: DietPlan, from: Date): { date: Date; tasks: PrepTask[] }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(startOfDay(from), i);
    return { date, tasks: prepTasksForEvening(plan, date) };
  }).filter((evening) => evening.tasks.length > 0);
}
