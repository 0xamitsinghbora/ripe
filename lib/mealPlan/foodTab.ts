import { addDays, differenceInCalendarDays, format, startOfDay } from "date-fns";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import { formatPrepTask, weekPrep } from "./prep";
import { formatInteger } from "@/shared/math";

/** The seven days of the week `today` is in, from the user's first day of the week (0 = Sunday). */
export function weekDates(today: Date, firstDay: number): Date[] {
  const start = addDays(startOfDay(today), -((today.getDay() - firstDay + 7) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** "Dal, rotis and curd · Poha · 4 more": the first two, then how many are left. */
export function namesLine(names: readonly string[]): string {
  const shown = names.slice(0, 2).join(" · ");
  return names.length > 2 ? `${shown} · ${names.length - 2} more` : shown;
}

/** The next evening with something to soak, ferment or set, for the Food tab's card. */
export function nextPrepCard(
  plan: DietPlan,
  today: Date,
  foodName: (name: string) => string = (name) => name,
): { title: string; detail: string } {
  const evening = weekPrep(plan, today).at(0);
  if (!evening) return { title: "Prep ahead", detail: "Nothing to soak this week" };
  const [task, ...others] = evening.tasks;
  const label = formatPrepTask(task.kind, foodName(task.food).replace(/\s*\(.*?\)/g, ""));
  return {
    title: differenceInCalendarDays(evening.date, today) === 0 ? "Prep tonight" : `Prep on ${format(evening.date, "EEEE")}`,
    detail: others.length > 0 ? `${label}, and ${others.length} more` : label,
  };
}

/** What the plan is being matched to, as the steps shown while it's made. */
export function makingSteps(input: { calories: number; mealsPerDay?: number; meatDays?: number }): string[] {
  return [
    `Matching ${formatInteger(input.calories)} kcal a day`,
    input.mealsPerDay ? `Picking ${input.mealsPerDay * 7} meals you'll like` : "Picking meals you'll like",
    ...(input.meatDays
      ? [`Keeping ${input.meatDays === 1 ? "1 day" : `${input.meatDays} days`} for meat, fish or eggs`]
      : []),
    "Building one shopping list",
    "Planning what to prep ahead",
  ];
}

/** "Breakfast · 320 kcal · 15 min". On a narrow phone it only breaks between the parts. */
export function planMealMeta(slot: string, meal: Pick<DietPlanMeal, "totalCalories">, timing?: string): string {
  return [slot, `${formatInteger(meal.totalCalories)} kcal`, timing]
    .filter((part) => part !== undefined)
    .map((part) => part.replace(/ /g, "\u00a0"))
    .join(" · ");
}
