import type { Meal, MealItem } from "@/shared/domain";

/** What a deleted meal looked like, kept so Undo can put it back exactly. */
export type DeletedMeal = { meal: Meal; items: MealItem[] };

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
