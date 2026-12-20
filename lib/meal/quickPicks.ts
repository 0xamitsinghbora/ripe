import type { MealItemInput } from "@/shared/domain";
import { formatAmount } from "@/lib/food/formatAmount";
import { formatInteger } from "@/shared/math";

/** Something that can go in the basket: a food, a saved meal, or a meal eaten before. */
export type QuickPick = {
  /** Stable across lists, so a food picked from search is also ticked among the user's own. */
  id: string;
  name: string;
  /** "1 bowl", "Yesterday, lunch". */
  meta: string;
  kcal: number;
  items: MealItemInput[];
  /** Set for a saved meal, which counts how often it's logged. */
  recipeId?: string;
};

const kcalOf = (items: readonly MealItemInput[]) =>
  items.reduce((sum, item) => sum + (item.macrosPer100g.calories * item.grams) / 100, 0);

/** One food at its usual portion. */
export function foodPick(item: MealItemInput): QuickPick {
  return {
    id: `food:${item.name.trim().toLowerCase()}`,
    name: item.name,
    meta: formatAmount(item.name, item.grams),
    kcal: kcalOf([item]),
    items: [item],
  };
}

/** A whole meal, saved or eaten before. */
export function mealPick(id: string, name: string, meta: string, items: MealItemInput[], recipeId?: string): QuickPick {
  return { id, name, meta, kcal: kcalOf(items), items, ...(recipeId ? { recipeId } : {}) };
}

/** Picks whose name has every typed word, in the order given, each once. */
export function matchingPicks<T extends QuickPick>(picks: readonly T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  return picks.filter((pick) => {
    const name = pick.name.toLowerCase();
    if (seen.has(pick.id) || !words.every((word) => name.includes(word))) return false;
    seen.add(pick.id);
    return true;
  });
}

/** "Add 2 foods · 610 kcal"; "Add" while the basket is empty. */
export function basketLabel(basket: readonly QuickPick[]): string {
  if (basket.length === 0) return "Add";
  const kcal = formatInteger(basket.reduce((sum, pick) => sum + pick.kcal, 0));
  return `Add ${basket.length === 1 ? "1 food" : `${basket.length} foods`} · ${kcal} kcal`;
}

/** What the logged meal is called: up to two names, then how many more. */
export function basketName(basket: readonly QuickPick[]): string {
  const names = basket.map((pick) => pick.name);
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
}
