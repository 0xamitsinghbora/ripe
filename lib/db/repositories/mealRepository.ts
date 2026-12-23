import { readJson, storage, writeJson } from "../../storage/mmkv";
import { fnv1a32, normalizeName, round1 } from "@/shared/math";
import {
  addNutrients,
  addScaledMacros,
  addScaledMicros,
  emptyNutrients,
  zeroMacros,
  zeroMicros,
} from "@/shared/nutrition/nutrientShape";
import generateId from "../id";
import { withInterruptedSettled, withRestoredMeal, type DeletedMeal } from "./mealRestore";
import { mealTypeForTime } from "../../meal/mealTime";
import { getProfile } from "./profileRepository";
import { isQueuedTextMeal } from "./textMealQueueRepository";
import { type Macros, type Meal, type MealItem, type MealStatus, type MealType, type MealItemInput, type MealWithItems, type Micros, type Nutrients, dayRollover } from "@/shared/domain";
import { withOilLevel, type OilLevel } from "@/lib/food/oilLevel";
import { rememberPortion, rememberUnitCorrection } from "@/lib/food/personal";
import { trackEvent } from "@/lib/analytics";

/**
 * MMKV-backed persistence for the user's meal log.
 *
 * Meals and meal items are stored as two JSON arrays. At personal scale
 * (hundreds of entries) this is fast and simple; each write reparses/reserializes
 * the relevant array. Meal totals are recomputed from items on every change.
 */

export const MEALS_KEY = "meals";
export const MEAL_ITEMS_KEY = "meal_items";
export const MEAL_NUTRIENT_CATALOG_KEY = "meal_nutrient_catalog";

type NutrientCatalog = Record<string, Nutrients>;
type StoredMealItem = Omit<MealItem, "nutrientsPer100g"> & {
  nutrientsPer100g?: Nutrients;
  nutrientRef?: string;
};

/** Hydrates deduplicated `nutrientRef` pointers back into full `MealItem` objects. */
export function hydrateMealItems(items: StoredMealItem[], catalog: NutrientCatalog): MealItem[] {
  return items.map((item) => {
    if (item.nutrientsPer100g) return item as MealItem;
    const { nutrientRef, ...rest } = item;
    return {
      ...rest,
      nutrientsPer100g: (nutrientRef ? catalog[nutrientRef] : undefined) ?? emptyNutrients(),
    };
  });
}

// --- Raw array helpers ------------------------------------------------------

function readMeals(): Meal[] {
  return readJson<Meal[]>(MEALS_KEY, []);
}

function writeMeals(meals: Meal[]): void {
  writeJson(MEALS_KEY, meals);
}

function readMealItems(): MealItem[] {
  const raw = readJson<StoredMealItem[]>(MEAL_ITEMS_KEY, []);
  if (raw.length === 0) return [];
  const catalog = readJson<NutrientCatalog>(MEAL_NUTRIENT_CATALOG_KEY, {});
  return hydrateMealItems(raw, catalog);
}

function writeMealItems(items: MealItem[]): void {
  // Deduplicate identical per-100g nutrient snapshots across historical items (ISSUE-0128).
  const catalog: NutrientCatalog = {};
  const compact: StoredMealItem[] = items.map((item) => {
    const { nutrientsPer100g, ...rest } = item;
    const key = fnv1a32(JSON.stringify(nutrientsPer100g)).toString(36);
    if (!(key in catalog)) catalog[key] = nutrientsPer100g;
    return { ...rest, nutrientRef: key };
  });
  writeJson(MEAL_NUTRIENT_CATALOG_KEY, catalog);
  writeJson(MEAL_ITEMS_KEY, compact);
}

// --- Totals -----------------------------------------------------------------

/** Computes a meal's totals from its items, weighting quality score by calories. */
export function computeMealTotals(items: Pick<MealItem, "grams" | "macrosPer100g" | "microsPer100g" | "nutrientsPer100g">[]): {
  totalMacros: Macros;
  totalMicros: Micros;
  totalNutrients: Nutrients;
} {
  let totalMacros = zeroMacros();
  let totalMicros = zeroMicros();
  let totalNutrients = emptyNutrients();
  let weightedScore = 0;
  let scoreCalories = 0;

  for (const item of items) {
    const factor = item.grams / 100;
    const itemCalories = item.macrosPer100g.calories * factor;
    totalMacros = addScaledMacros(totalMacros, item.macrosPer100g, factor);
    totalMicros = addScaledMicros(totalMicros, { ...item.microsPer100g, score: 0 }, factor);
    totalNutrients = addNutrients(totalNutrients, item.nutrientsPer100g, factor);
    weightedScore += item.microsPer100g.score * itemCalories;
    scoreCalories += itemCalories;
  }

  totalMicros.score =
    scoreCalories > 0
      ? weightedScore / scoreCalories
      : items.length > 0
        ? items.reduce((sum, item) => sum + item.microsPer100g.score, 0) / items.length
        : 0;

  return { totalMacros, totalMicros, totalNutrients };
}

function recomputeMealTotals(mealId: string): void {
  const meals = readMeals();
  const index = meals.findIndex((m) => m.id === mealId);
  if (index === -1) return;

  const items = readMealItems().filter((i) => i.mealId === mealId);
  const { totalMacros, totalMicros, totalNutrients } = computeMealTotals(items);

  meals[index] = {
    ...meals[index],
    totalMacros,
    totalMicros,
    totalNutrients,
    updatedAt: Date.now(),
  };
  writeMeals(meals);
}

// --- Meal CRUD --------------------------------------------------------------

export function createMeal(params: {
  status: MealStatus;
  name?: string;
  photoUri?: string;
  mealType?: MealType;
}): Meal {
  const now = Date.now();
  const meal: Meal = {
    id: generateId(),
    status: params.status,
    name: params.name,
    photoUri: params.photoUri,
    // Every meal gets a slot, guessed from the time when the user didn't
    // pick one (photos, barcodes), so it counts against the plan's meal.
    mealType: params.mealType ?? mealTypeForTime(new Date(now), dayRollover(getProfile().data)),
    createdAt: now,
    updatedAt: now,
  };
  const meals = readMeals();
  meals.push(meal);
  writeMeals(meals);
  return meal;
}

/** Creates a meal, writes its items and totals, and marks it done in one read/write per key. */
export function logCompletedMeal(params: {
  name?: string;
  mealType?: MealType;
  items: MealItemInput[];
  servings?: number;
}): string {
  const now = Date.now();
  const mealId = generateId();
  const newItems: MealItem[] = params.items.map((input) => ({
    ...input,
    id: generateId(),
    mealId,
  }));
  const { totalMacros, totalMicros, totalNutrients } = computeMealTotals(newItems);
  const meal: Meal = {
    id: mealId,
    status: "done",
    name: params.name,
    mealType: params.mealType ?? mealTypeForTime(new Date(now), dayRollover(getProfile().data)),
    ...(params.servings !== undefined ? { servings: params.servings } : {}),
    totalMacros,
    totalMicros,
    totalNutrients,
    createdAt: now,
    updatedAt: now,
  };
  const allItems = readMealItems();
  allItems.push(...newItems);
  writeMealItems(allItems);
  const meals = readMeals();
  meals.push(meal);
  writeMeals(meals);
  return mealId;
}

/**
 * Logs an estimated meal on a past day (a missed day filled with the usual
 * meal): done at once, marked `estimated`, at `createdAt`.
 */
export function logEstimatedMeal(params: {
  createdAt: number;
  name?: string;
  mealType: MealType;
  items: MealItemInput[];
}): string {
  const meal: Meal = {
    id: generateId(),
    status: "done",
    name: params.name,
    mealType: params.mealType,
    estimated: true,
    createdAt: params.createdAt,
    updatedAt: Date.now(),
  };
  writeMeals([...readMeals(), meal].sort((a, b) => a.createdAt - b.createdAt));
  replaceMealItems(meal.id, params.items);
  return meal.id;
}

export function getMeal(mealId: string): Meal | null {
  return readMeals().find((m) => m.id === mealId) ?? null;
}

export function getMealWithItems(mealId: string): MealWithItems | null {
  const meal = getMeal(mealId);
  if (!meal) return null;
  const mealItems = readMealItems().filter((i) => i.mealId === mealId);
  return { meal, mealItems };
}

export function updateMeal(
  mealId: string,
  patch: Partial<Omit<Meal, "id" | "createdAt">>
): void {
  const meals = readMeals();
  const index = meals.findIndex((m) => m.id === mealId);
  if (index === -1) return;
  meals[index] = { ...meals[index], ...patch, updatedAt: Date.now() };
  writeMeals(meals);
}

/** Run once as the app starts, before anything is analysed. */
export function settleInterruptedMeals(): void {
  const withItems = new Set(readMealItems().map((item) => item.mealId));
  const meals = withInterruptedSettled(readMeals(), (id) => withItems.has(id), isQueuedTextMeal);
  if (meals) writeMeals(meals);
}

/** Moves a meal to another slot or time. Meals stay in the order they were eaten. */
export function moveMeal(mealId: string, to: { mealType: MealType; createdAt: number }): void {
  const meals = readMeals().map((meal) => (meal.id === mealId ? { ...meal, ...to, updatedAt: Date.now() } : meal));
  writeMeals(meals.sort((a, b) => a.createdAt - b.createdAt));
}

/**
 * Deletes a meal and its items. Returns what was deleted, so an Undo toast
 * can hand it to `restoreMeal`; null when there was no such meal.
 */
export function deleteMeal(mealId: string): DeletedMeal | null {
  const meals = readMeals();
  const target = meals.find((m) => m.id === mealId);
  if (!target) return null;
  const allItems = readMealItems();
  writeMeals(meals.filter((m) => m.id !== mealId));
  writeMealItems(allItems.filter((i) => i.mealId !== mealId));
  if (target.status === "done") {
    trackEvent("meal_deleted", { meal_type: target.mealType });
  }
  return { meal: target, items: allItems.filter((i) => i.mealId === mealId) };
}

/** Undo for `deleteMeal`: puts the meal and its items back as they were. */
export function restoreMeal(deleted: DeletedMeal): void {
  const restored = withRestoredMeal(readMeals(), readMealItems(), deleted);
  writeMeals(restored.meals);
  writeMealItems(restored.items);
}

/**
 * Strips photo references (`photoUri`, `photoId`) from meals created before
 * `cutoffMs` while preserving the logged nutrition records.
 */
export function clearExpiredMealPhotos(cutoffMs: number): { clearedUris: string[]; clearedCount: number } {
  const meals = readMeals();
  const clearedUris: string[] = [];
  let clearedCount = 0;
  const now = Date.now();
  const next = meals.map((meal) => {
    if (meal.createdAt >= cutoffMs || (!meal.photoUri && !meal.photoId)) return meal;
    if (meal.photoUri) clearedUris.push(meal.photoUri);
    clearedCount++;
    return {
      ...meal,
      photoUri: undefined,
      photoId: undefined,
      updatedAt: now,
    };
  });
  if (clearedCount > 0) writeMeals(next);
  return { clearedUris, clearedCount };
}

// --- Meal item operations ---------------------------------------------------

export type { MealItemInput };

export function replaceMealItems(
  mealId: string,
  itemInputs: MealItemInput[]
): void {
  const others = readMealItems().filter((i) => i.mealId !== mealId);
  const newItems: MealItem[] = itemInputs.map((input) => ({
    ...input,
    id: generateId(),
    mealId,
  }));
  writeMealItems([...others, ...newItems]);
  recomputeMealTotals(mealId);
}

/**
 * The user set an item's amount: it's checked now, and remembered as their
 * usual portion and, for an item measured in a katori, bowl, ladle
 * or glass, as a reading of that vessel's real size.
 */
export function updateMealItemGrams(itemId: string, grams: number): void {
  const items = readMealItems();
  const index = items.findIndex((i) => i.id === itemId);
  if (index === -1) return;
  const { review: _review, ...item } = items[index];
  items[index] = { ...item, grams };
  writeMealItems(items);
  recomputeMealTotals(item.mealId);
  rememberPortion(item.name, grams);
  if (item.portion) rememberUnitCorrection(item.id, item.portion, grams);
}

/**
 * Takes a food out of its meal; a meal's only food takes the meal with it.
 * Returns what puts it back, or null when the food is already gone.
 */
export function removeMealItem(itemId: string): (() => void) | null {
  const items = readMealItems();
  const index = items.findIndex((i) => i.id === itemId);
  if (index === -1) return null;
  const item = items[index];
  if (items.filter((i) => i.mealId === item.mealId).length === 1) {
    const deleted = deleteMeal(item.mealId);
    return deleted && (() => { restoreMeal(deleted); });
  }
  writeMealItems(items.filter((i) => i.id !== itemId));
  recomputeMealTotals(item.mealId);
  return () => {
    const now = readMealItems();
    // The meal may have been deleted, or the food put back, since.
    if (!getMeal(item.mealId) || now.some((i) => i.id === itemId)) return;
    writeMealItems([...now.slice(0, index), item, ...now.slice(index)]);
    recomputeMealTotals(item.mealId);
  };
}

/** Light, medium or heavy oil for a dish: changes its fat, then the meal's totals. */
export function setMealItemOil(itemId: string, level: OilLevel): void {
  const items = readMealItems();
  const index = items.findIndex((i) => i.id === itemId);
  if (index === -1) return;
  const next = withOilLevel(items[index], level);
  if (next === items[index]) return;
  const { review: _review, ...checked } = next;
  items[index] = checked;
  writeMealItems(items);
  recomputeMealTotals(next.mealId);
}

export const MIN_SERVINGS = 0.5;
export const MAX_SERVINGS = 20;

/**
 * Sets how many servings of a meal were eaten. Every item's grams scale by
 * new / old servings, then totals are recomputed, so day totals and nutrient
 * screens need no servings awareness.
 */
export function setMealServings(mealId: string, servings: number): void {
  const next = Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, Math.round(servings * 2) / 2));
  const meal = getMeal(mealId);
  if (!meal) return;
  const current = meal.servings ?? 1;
  if (next === current) return;

  const factor = next / current;
  writeMealItems(
    readMealItems().map((item) =>
      item.mealId === mealId
        ? {
            ...item,
            grams: round1(item.grams * factor),
            // More servings is more of the vessel, not a bigger one.
            ...(item.portion
              ? { portion: { ...item.portion, amount: item.portion.amount * factor, standardGrams: item.portion.standardGrams * factor } }
              : {}),
          }
        : item,
    ),
  );
  updateMeal(mealId, { servings: next });
  recomputeMealTotals(mealId);
}

// --- Queries ----------------------------------------------------------------

/** Returns non-deleted meals created within [startMs, endMs). */
export function getMealsBetween(startMs: number, endMs: number): Meal[] {
  return readMeals()
    .filter(
      (m) =>
        m.status !== "deleted" &&
        m.createdAt >= startMs &&
        m.createdAt < endMs
    )
    .sort((a, b) => a.createdAt - b.createdAt);
}

/** Returns all non-deleted meals, newest first. */
export function getAllMeals(): Meal[] {
  return readMeals()
    .filter((m) => m.status !== "deleted")
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Counts how many times each food name appears in non-deleted done meals, excluding `excludeMealIds`. */
export function getLoggedFoodCounts(excludeMealIds?: ReadonlySet<string>): Map<string, number> {
  const doneIds = new Set(
    readMeals()
      .filter((m) => m.status === "done" && !excludeMealIds?.has(m.id))
      .map((m) => m.id),
  );
  const counts = new Map<string, number>();
  for (const item of readMealItems()) {
    if (!doneIds.has(item.mealId)) continue;
    const name = normalizeName(item.name);
    if (!name) continue;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return counts;
}

export function resetMeals(): void {
  storage.delete(MEALS_KEY);
  storage.delete(MEAL_ITEMS_KEY);
  storage.delete(MEAL_NUTRIENT_CATALOG_KEY);
}
