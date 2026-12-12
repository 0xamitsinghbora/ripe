import { storage } from "../../storage/mmkv";
import { track } from "../../analytics/events";
import { isLogged } from "../../progress/streaks";
import type { FoodIdentity, Meal, MealItem, MealItemInput, MealType } from "../types";
import { createMeal, getMealWithItems, replaceMealItems, updateMeal } from "./mealRepository";

/**
 * One-tap logging shortcuts: favourite foods the user starred, foods they log
 * most often, and copying a meal they already logged.
 *
 * Favourites are stored as a JSON array under `favourite_foods` (synced). Each
 * keeps its own copy of the item at the portion it was starred with, so it
 * survives the meal it came from being edited or deleted.
 */

export const FAVOURITE_FOODS_KEY = "favourite_foods";

export type FavouriteFood = {
  /** The food's key (see `foodKey`), so a food is starred once. */
  id: string;
  item: MealItemInput;
  createdAt: number;
  updatedAt: number;
};

/** A food the user logs often, with the portion they used last. */
export type FrequentFood = {
  id: string;
  item: MealItemInput;
  timesLogged: number;
  lastLoggedAt: number;
};

/** Stable key for "the same food" across meals. */
export function foodKey(identity: FoodIdentity, name: string): string {
  // Manual items get a fresh id each time they're typed: match them by name.
  if (identity.source === "manual") return `manual:${name.trim().toLowerCase()}`;
  return `${identity.source}:${identity.id}`;
}

function itemKey(item: Pick<MealItem, "foodIdentity" | "name">): string {
  return foodKey(item.foodIdentity, item.name.en);
}

/** An item to log again; a "check this" flag from its first photo doesn't carry over. */
function toInput({ id: _id, mealId: _mealId, review: _review, ...input }: MealItem): MealItemInput {
  return input;
}

// --- Favourites --------------------------------------------------------------

export function readFavouriteFoods(): FavouriteFood[] {
  const raw = storage.getString(FAVOURITE_FOODS_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as FavouriteFood[];
  } catch {
    return [];
  }
}

function writeFavouriteFoods(foods: FavouriteFood[]): void {
  storage.set(FAVOURITE_FOODS_KEY, JSON.stringify(foods));
}

export function isFavouriteItem(favourites: FavouriteFood[], item: Pick<MealItem, "foodIdentity" | "name">): boolean {
  const key = itemKey(item);
  return favourites.some((f) => f.id === key);
}

/** Stars or un-stars a logged item's food. Returns whether it's now a favourite. */
export function toggleFavouriteFood(item: MealItem): boolean {
  const key = itemKey(item);
  const favourites = readFavouriteFoods();
  if (favourites.some((f) => f.id === key)) {
    writeFavouriteFoods(favourites.filter((f) => f.id !== key));
    return false;
  }
  const now = Date.now();
  writeFavouriteFoods([...favourites, { id: key, item: toInput(item), createdAt: now, updatedAt: now }]);
  track("food_favourited");
  return true;
}

export function removeFavouriteFood(id: string): void {
  writeFavouriteFoods(readFavouriteFoods().filter((f) => f.id !== id));
}

/** Newest first. */
export function sortFavourites(foods: FavouriteFood[]): FavouriteFood[] {
  return [...foods].sort((a, b) => b.updatedAt - a.updatedAt);
}

// --- Frequent foods ----------------------------------------------------------

const FREQUENT_WINDOW_DAYS = 60;
/** A food logged once is not a habit yet. */
const MIN_TIMES = 2;

/**
 * Foods logged at least twice in the last 60 days, most logged first, each at
 * the portion used most recently.
 */
export function getFrequentFoods(
  meals: Pick<Meal, "id" | "status" | "createdAt">[],
  items: MealItem[],
  now: number,
  limit = 8,
): FrequentFood[] {
  const since = now - FREQUENT_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const loggedAt = new Map<string, number>();
  for (const meal of meals) {
    if (isLogged(meal) && meal.createdAt >= since) loggedAt.set(meal.id, meal.createdAt);
  }

  const foods = new Map<string, FrequentFood>();
  for (const item of items) {
    const at = loggedAt.get(item.mealId);
    if (at === undefined) continue;
    const key = itemKey(item);
    const found = foods.get(key);
    if (!found) {
      foods.set(key, { id: key, item: toInput(item), timesLogged: 1, lastLoggedAt: at });
      continue;
    }
    found.timesLogged += 1;
    if (at > found.lastLoggedAt) {
      found.lastLoggedAt = at;
      found.item = toInput(item);
    }
  }

  return [...foods.values()]
    .filter((f) => f.timesLogged >= MIN_TIMES)
    .sort((a, b) => b.timesLogged - a.timesLogged || b.lastLoggedAt - a.lastLoggedAt)
    .slice(0, limit);
}

// --- Logging -----------------------------------------------------------------

/** Logs one food as a new meal now and returns the meal's id. */
export function logFood(
  item: MealItemInput,
  method: "favourite" | "frequent" | "search",
  mealType?: MealType,
): string {
  const meal = createMeal({ status: "processing", name: item.name.en, mealType });
  replaceMealItems(meal.id, [item]);
  updateMeal(meal.id, { status: "done" });
  track("meal_logged", { method, item_count: 1 });
  return meal.id;
}

/**
 * Logs a copy of an earlier meal now ("same as yesterday") and returns the new
 * meal's id. The photo is left behind: it belongs to the original meal.
 */
export function copyMeal(mealId: string, mealType?: MealType): string {
  const found = getMealWithItems(mealId);
  if (!found || found.mealItems.length === 0) throw new Error(`Nothing to copy in meal ${mealId}`);
  const { meal, mealItems } = found;
  const copy = createMeal({
    status: "processing",
    name: meal.name ?? mealItems.map((i) => i.name.en).join(", "),
    mealType: mealType ?? meal.mealType,
  });
  replaceMealItems(copy.id, mealItems.map(toInput));
  updateMeal(copy.id, { status: "done", servings: meal.servings });
  track("meal_logged", { method: "copy", item_count: mealItems.length });
  return copy.id;
}

export function resetFavouriteFoods(): void {
  storage.delete(FAVOURITE_FOODS_KEY);
}
