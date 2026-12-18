import { addDays, format } from "date-fns";
import { formatAmount } from "@/lib/food/formatAmount";
import { dayKey } from "@/lib/mealPlan/planDay";
import type { FamilyPrepDish, FamilyPrepMealGroup } from "@/shared/family";
import foodDisplayName from "@/shared/plans/foodDisplayName";

/** Days of planned meals each member sends (see `pushFamilyUpdates`). */
export const FAMILY_PREP_DAYS = 3;

export type PrepDay = { key: string; label: string };

/** "Today", "Tomorrow", then the weekday: the days the cook can look at. */
export function prepDays(today: Date): PrepDay[] {
  return Array.from({ length: FAMILY_PREP_DAYS }, (_, i) => {
    const date = addDays(today, i);
    const label = i === 0 ? "Today" : i === 1 ? "Tomorrow" : format(date, "EEEE");
    return { key: dayKey(date), label };
  });
}

/**
 * A food's name on the cook's list. Someone in the family may be Jain, so
 * "(Jain Friendly)" stays: it changes how the dish is cooked.
 */
export function prepFoodName(name: string): string {
  return foodDisplayName(name, "jain");
}

/** "Ravi 220 g · Asha 150 g". */
export function portionLine(dish: FamilyPrepDish): string {
  return dish.portions.map((p) => `${p.name} ${formatAmount(dish.name, p.grams)}`).join(" · ");
}

/** Everyone who has food on this day's list. */
export function peopleCooking(groups: readonly FamilyPrepMealGroup[]): string[] {
  const names = new Set<string>();
  for (const group of groups) for (const dish of group.dishes) for (const p of dish.portions) names.add(p.name);
  return [...names];
}

const MEAL_NAMES: Record<FamilyPrepMealGroup["mealType"], string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  snack: "Snack",
  dinner: "Dinner",
};

export function prepMealName(mealType: FamilyPrepMealGroup["mealType"]): string {
  return MEAL_NAMES[mealType];
}

/** The family shopping list as plain text, for the share sheet. */
export function familyShoppingText(items: readonly { name: string; totalGrams: number }[], days: number): string {
  const lines = items.map((item) => `• ${prepFoodName(item.name)}: ${formatAmount(item.name, item.totalGrams)}`);
  return [`Family shopping for ${days} days`, ...lines].join("\n");
}
