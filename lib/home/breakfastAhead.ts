import { addDays, isSameDay, startOfDay } from "date-fns";
import { planDayFor } from "@/lib/mealPlan/planDay";
import { formatPrepTask, prepTasksForEvening } from "@/lib/mealPlan/prep";
import type { DietPlan } from "@/shared/plans";

export type BreakfastAhead = {
  name: string;
  /** False after midnight: it's today's breakfast already. */
  isTomorrow: boolean;
  /** "Soak moong tonight": what it needs before bed. */
  prep?: string;
};

/** The next breakfast on the plan, seen late at night. Null when the plan has none that day. */
export function breakfastAhead(plan: DietPlan, now: Date): BreakfastAhead | null {
  const isTomorrow = now.getHours() >= 12;
  const day = isTomorrow ? addDays(startOfDay(now), 1) : startOfDay(now);
  const meal = planDayFor(plan, day).meals.find((m) => m.mealType === "breakfast");
  if (!meal) return null;
  const task = prepTasksForEvening(plan, addDays(day, -1)).find(
    (t) => t.mealType === "breakfast" && isSameDay(t.date, day),
  );
  return { name: meal.name, isTomorrow, ...(task ? { prep: `${formatPrepTask(task.kind, task.food)} tonight` } : {}) };
}
