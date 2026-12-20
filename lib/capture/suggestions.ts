import type { Meal, MealItemInput, MealType } from "@/shared/domain";
import { formatInteger } from "@/shared/math";

/** Something to log again in one tap: an earlier meal, a food or a saved recipe. */
export type SuggestionSource =
  | { type: "meal"; mealId: string }
  | { type: "food"; item: MealItemInput }
  | { type: "recipe"; recipeId: string };

export type Suggestion = {
  key: string;
  name: string;
  calories: number;
  /** Times logged in the last seven days. */
  thisWeek: number;
  source: SuggestionSource;
};

type Ranked = Suggestion & { atSlot: number; times: number };

type Input = {
  meals: readonly Pick<Meal, "id" | "name" | "status" | "createdAt" | "mealType" | "totalMacros">[];
  foods: readonly { item: MealItemInput; timesLogged: number }[];
  recipes: readonly {
    id: string;
    name: string;
    items: readonly MealItemInput[];
    mealType?: MealType;
    timesLogged: number;
  }[];
  /** What's typed so far. */
  query: string;
  slot: MealType;
  now: number;
  limit?: number;
};

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 60;

const keyOf = (name: string) => name.trim().toLowerCase();
const caloriesOf = (items: readonly MealItemInput[]) =>
  items.reduce((sum, item) => sum + (item.macrosPer100g.calories * item.grams) / 100, 0);

function usualMeals(meals: Input["meals"], slot: MealType, now: number): Ranked[] {
  const found = new Map<string, Ranked>();
  // Newest first, so the copy kept is the portion used last.
  for (const meal of [...meals].sort((a, b) => b.createdAt - a.createdAt)) {
    const age = now - meal.createdAt;
    if (meal.status !== "done" || !meal.name || !meal.totalMacros || age > WINDOW_DAYS * DAY_MS) continue;
    const key = keyOf(meal.name);
    const entry: Ranked = found.get(key) ?? {
      key,
      name: meal.name,
      calories: meal.totalMacros.calories,
      thisWeek: 0,
      source: { type: "meal", mealId: meal.id },
      atSlot: 0,
      times: 0,
    };
    entry.times += 1;
    if (age <= 7 * DAY_MS) entry.thisWeek += 1;
    if (meal.mealType === slot) entry.atSlot += 1;
    found.set(key, entry);
  }
  return [...found.values()];
}

/**
 * What to offer above the capture bar: what's usually eaten at this time of
 * day, or, once something is typed, everything whose name contains it. The
 * same name never shows twice; a whole meal beats a recipe beats one food.
 */
export function captureSuggestions({ meals, foods, recipes, query, slot, now, limit = 3 }: Input): Suggestion[] {
  const all: Ranked[] = [
    ...usualMeals(meals, slot, now),
    ...recipes.map(
      (r): Ranked => ({
        key: keyOf(r.name),
        name: r.name,
        calories: caloriesOf(r.items),
        thisWeek: 0,
        source: { type: "recipe", recipeId: r.id },
        atSlot: r.mealType === slot ? r.timesLogged : 0,
        times: r.timesLogged,
      }),
    ),
    ...foods.map(
      (f): Ranked => ({
        key: keyOf(f.item.name),
        name: f.item.name,
        calories: caloriesOf([f.item]),
        thisWeek: 0,
        source: { type: "food", item: f.item },
        atSlot: 0,
        times: f.timesLogged,
      }),
    ),
  ];
  const typed = keyOf(query);
  const seen = new Set<string>();
  return all
    .filter((s) => {
      if (seen.has(s.key) || !s.key.includes(typed)) return false;
      seen.add(s.key);
      return true;
    })
    .sort((a, b) => b.atSlot - a.atSlot || b.thisWeek - a.thisWeek || b.times - a.times)
    .slice(0, limit)
    .map(({ key, name, calories, thisWeek, source }) => ({ key, name, calories, thisWeek, source }));
}

/** "445 kcal · 4 times this week" */
export function suggestionMeta({ calories, thisWeek }: Pick<Suggestion, "calories" | "thisWeek">): string {
  const kcal = `${formatInteger(calories)} kcal`;
  if (thisWeek === 0) return kcal;
  return `${kcal} · ${thisWeek === 1 ? "once" : `${thisWeek} times`} this week`;
}
