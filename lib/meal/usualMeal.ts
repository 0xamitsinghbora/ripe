import { isLogged } from "@/lib/progress/streaks";
import type { Meal, MealType } from "@/shared/domain";
import { DAY_MS } from "@/shared/math";

const WINDOW_MS = 14 * DAY_MS;
/** Logged this often in two weeks, a meal is the usual one. */
const MIN_TIMES = 3;

export type UsualMeal = {
  /** The last time it was logged, to copy. */
  mealId: string;
  name: string;
  calories: number;
};

type History = readonly Pick<Meal, "id" | "name" | "status" | "createdAt" | "mealType" | "totalMacros">[];

/** What's usually eaten at `slot`: the meal logged there most in the last 14 days, 3 times or more. */
export function usualMealFor(slot: MealType, history: History, now = Date.now()): UsualMeal | null {
  const found = new Map<string, { usual: UsualMeal; times: number; lastAt: number }>();
  for (const meal of history) {
    const age = now - meal.createdAt;
    if (meal.mealType !== slot || !isLogged(meal) || !meal.name || !meal.totalMacros || age < 0 || age > WINDOW_MS) continue;
    const key = meal.name.trim().toLowerCase();
    const seen = found.get(key);
    const usual = { mealId: meal.id, name: meal.name.trim(), calories: Math.round(meal.totalMacros.calories) };
    // The newest copy holds the portion used last.
    if (!seen || meal.createdAt > seen.lastAt) found.set(key, { usual, times: (seen?.times ?? 0) + 1, lastAt: meal.createdAt });
    else seen.times += 1;
  }
  const best = [...found.values()].sort((a, b) => b.times - a.times || b.lastAt - a.lastAt).at(0);
  return best && best.times >= MIN_TIMES ? best.usual : null;
}
