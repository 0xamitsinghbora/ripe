import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import { planDayAt } from "./planDay";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The planned calories of each weekday, and what a day has on average. `fiberOf` adds up a day's fibre. */
export function planWeek(plan: DietPlan, fiberOf: (meals: DietPlanMeal[]) => number) {
  const days = WEEKDAYS.map((name, weekday) => {
    const day = planDayAt(plan, weekday);
    return {
      name,
      letter: name.charAt(0),
      value: day.totalCalories,
      macros: day.totalMacros,
      fiber: fiberOf(day.meals),
    };
  });
  const average = (values: number[]) => Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  return {
    days,
    macros: {
      protein: average(days.map((day) => day.macros.protein)),
      carbs: average(days.map((day) => day.macros.carbs)),
      fat: average(days.map((day) => day.macros.fat)),
    },
    fiber: average(days.map((day) => day.fiber)),
  };
}

/** "29 g a day", and whether that reaches the goal. */
export function fiberNote(fiber: number, goal: number | undefined): string {
  if (goal === undefined || goal <= 0) return `${fiber} g a day`;
  return fiber >= goal ? `${fiber} g a day, good` : `${fiber} g a day, goal ${Math.round(goal)} g`;
}

/** The server's "~₹7,500 / mo" in words. */
export function planCostNote(total: string | undefined): string | undefined {
  const text = total?.trim();
  if (!text) return undefined;
  const amount = /^~?\s*(.+?)\s*\/\s*mo$/.exec(text)?.[1];
  return amount ? `About ${amount} a month` : text;
}
