import { usualMealFor, type UsualMeal } from "@/lib/meal/usualMeal";
import { slotAt } from "@/lib/meal/slotAt";
import { dayOf, isLogged } from "@/lib/progress/streaks";
import type { Meal, MealType } from "@/shared/domain";

export type UsualState = {
  slot: MealType;
  /** The usual meal to offer; null when there isn't one. */
  usual: UsualMeal | null;
  /** What's already logged at this slot today. */
  logged: { name: string; calories: number } | null;
};

/** What the usual-meal widget says now: offer the usual meal, or show it's logged. */
export function usualState(meals: readonly Meal[], now: number, rollover = 0): UsualState {
  const slot = slotAt(new Date(now), meals, rollover);
  const today = dayOf(now, rollover);
  const last = meals
    .filter((m) => m.mealType === slot && isLogged(m) && dayOf(m.createdAt, rollover) === today)
    .sort((a, b) => b.createdAt - a.createdAt)
    .at(0);
  return {
    slot,
    usual: usualMealFor(slot, meals, now),
    logged: last ? { name: last.name ?? "Meal", calories: Math.round(last.totalMacros?.calories ?? 0) } : null,
  };
}
