import type { Meal, MealItem } from "@/shared/domain";

/** What a deleted meal looked like, kept so Undo can put it back exactly. */
export type DeletedMeal = { meal: Meal; items: MealItem[] };

/**
 * Meals still "being read" when the app starts were cut off when it closed:
 * nothing is reading them now. One that already had foods (a correction was
 * running) keeps them; a photo goes back to "Try again". Meals waiting for a
 * connection are left alone. Null when there is nothing to change.
 */
export function withInterruptedSettled(
  meals: readonly Meal[],
  hasItems: (mealId: string) => boolean,
  isQueued: (mealId: string) => boolean,
): Meal[] | null {
  const isCutOff = (meal: Meal) => (meal.status === "processing" || meal.status === "pending") && !isQueued(meal.id);
  if (!meals.some(isCutOff)) return null;
  return meals.map((meal) => (isCutOff(meal) ? { ...meal, status: hasItems(meal.id) ? "done" : "error" } : meal));
}

/**
 * Puts a deleted meal and its items back. Pure: takes and returns the stored
 * lists. A meal already present (Undo pressed twice) is left as it is.
 */
export function withRestoredMeal(
  meals: readonly Meal[],
  items: readonly MealItem[],
  deleted: DeletedMeal,
): { meals: Meal[]; items: MealItem[] } {
  if (meals.some((m) => m.id === deleted.meal.id)) return { meals: [...meals], items: [...items] };
  const itemIds = new Set(items.map((i) => i.id));
  return {
    meals: [...meals, deleted.meal].sort((a, b) => a.createdAt - b.createdAt),
    items: [...items, ...deleted.items.filter((i) => !itemIds.has(i.id))],
  };
}
