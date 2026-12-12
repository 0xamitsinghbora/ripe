import { storage } from "../../storage/mmkv";
import { fillMissingAminoAcids } from "@/shared/nutrition/estimateAminoAcids";
import { addNutrients, completeNutrients, emptyNutrients } from "@/shared/nutrition/nutrientShape";
import generateId from "../id";
import { mealTypeForTime } from "../../meal/mealTime";
import { getProfile } from "./profileRepository";
import type {
  Macros,
  Meal,
  MealItem,
  MealStatus,
  MealType,
  MealItemInput,
  MealWithItems,
  Micros,
  Nutrients,
} from "../types";
import { withOilLevel, type OilLevel } from "@/lib/food/oilLevel";
import { rememberPortion, rememberUnitCorrection } from "@/lib/food/personal";

/**
 * MMKV-backed persistence for the user's meal log.
 *
 * Meals and meal items are stored as two JSON arrays. At personal scale
 * (hundreds of entries) this is fast and simple; each write reparses/reserializes
 * the relevant array. Meal totals are recomputed from items on every change.
 */

const MEALS_KEY = "meals";
const MEAL_ITEMS_KEY = "meal_items";

// --- Raw array helpers ------------------------------------------------------

function readArray<T>(key: string): T[] {
  const raw = storage.getString(key);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as T[];
  } catch {
    return [];
  }
}

function writeArray(key: string, value: unknown[]): void {
  storage.set(key, JSON.stringify(value));
}

function readMeals(): Meal[] {
  backfillNutrients();
  return readArray<Meal>(MEALS_KEY);
}

function writeMeals(meals: Meal[]): void {
  writeArray(MEALS_KEY, meals);
}

function readMealItems(): MealItem[] {
  backfillNutrients();
  return readArray<MealItem>(MEAL_ITEMS_KEY);
}

function writeMealItems(items: MealItem[]): void {
  writeArray(MEAL_ITEMS_KEY, items);
}

// --- Nutrient fields ------------------------------------------------------------

/**
 * An item with every current nutrient field: fields added since it was saved
 * are filled (amino acids estimated from protein, the rest 0), and amino acids
 * are estimated from protein when none were measured.
 */
function withCompleteNutrients<T extends Pick<MealItem, "nutrientsPer100g">>(item: T): T {
  const complete = completeNutrients(item.nutrientsPer100g);
  const protein = fillMissingAminoAcids(complete.protein);
  if (complete === item.nutrientsPer100g && protein === complete.protein) return item;
  return { ...item, nutrientsPer100g: { ...complete, protein } };
}

const NUTRIENT_BACKFILL_KEY = "meal_items_nutrient_backfill_v2";
let nutrientBackfillChecked = false;

/**
 * One-off: items logged before amino acids were estimated hold zeros for them,
 * and items logged before the full nutrient list (all essential amino acids,
 * B vitamins, trace minerals, sugars, omega-3s) lack those fields. Fill both
 * and recompute their meals' totals.
 */
export function backfillNutrients(): void {
  if (nutrientBackfillChecked) return;
  nutrientBackfillChecked = true;
  if (storage.getBoolean(NUTRIENT_BACKFILL_KEY)) return;

  const items = readArray<MealItem>(MEAL_ITEMS_KEY);
  const changed = new Set<string>();
  const next = items.map((item) => {
    const filled = withCompleteNutrients(item);
    if (filled !== item) changed.add(item.mealId);
    return filled;
  });
  if (changed.size > 0) writeMealItems(next);
  // Every meal: a meal's stored totals predate the new fields even when its items didn't change.
  for (const meal of readArray<Meal>(MEALS_KEY)) recomputeMealTotals(meal.id);
  storage.set(NUTRIENT_BACKFILL_KEY, true);
}

// --- Totals -----------------------------------------------------------------

const emptyMacros: Macros = { calories: 0, protein: 0, fat: 0, carbs: 0 };
const emptyMicros: Micros = { score: 0, fiber: 0, sugar: 0, sodium: 0 };

/** Deep-adds `value * factor` into `acc` for any nested numeric structure. */
function addScaled<T>(acc: T, value: T, factor: number): T {
  if (typeof acc === "number" && typeof value === "number") {
    return (acc + value * factor) as T;
  }
  const result: Record<string, unknown> = {
    ...(acc as Record<string, unknown>),
  };
  for (const key of Object.keys(value as Record<string, unknown>)) {
    result[key] = addScaled(
      (acc as Record<string, unknown>)[key],
      (value as Record<string, unknown>)[key],
      factor
    );
  }
  return result as T;
}

/** Clones a plain object/number structure to avoid shared references. */
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Computes a meal's totals from its items, weighting quality score by calories. */
export function computeMealTotals(items: Pick<MealItem, "grams" | "macrosPer100g" | "microsPer100g" | "nutrientsPer100g">[]): {
  totalMacros: Macros;
  totalMicros: Micros;
  totalNutrients: Nutrients;
} {
  let totalMacros = clone(emptyMacros);
  let totalMicros = clone(emptyMicros);
  let totalNutrients = emptyNutrients();
  let weightedScore = 0;
  let scoreCalories = 0;

  for (const item of items) {
    const factor = item.grams / 100;
    const itemCalories = item.macrosPer100g.calories * factor;
    totalMacros = addScaled(totalMacros, item.macrosPer100g, factor);
    totalMicros = addScaled(totalMicros, item.microsPer100g, factor);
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
    mealType: params.mealType ?? mealTypeForTime(new Date(now), getProfile().data?.dayRolloverMinutes ?? 0),
    createdAt: now,
    updatedAt: now,
  };
  const meals = readMeals();
  meals.push(meal);
  writeMeals(meals);
  return meal;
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

export function deleteMeal(mealId: string): void {
  writeMeals(readMeals().filter((m) => m.id !== mealId));
  writeMealItems(readMealItems().filter((i) => i.mealId !== mealId));
}

// --- Meal item operations ---------------------------------------------------

export type { MealItemInput };

export function replaceMealItems(
  mealId: string,
  itemInputs: MealItemInput[]
): void {
  const others = readMealItems().filter((i) => i.mealId !== mealId);
  const newItems: MealItem[] = itemInputs.map((input) => ({
    ...withCompleteNutrients(input),
    id: generateId(),
    mealId,
  }));
  writeMealItems([...others, ...newItems]);
  recomputeMealTotals(mealId);
}

export function getMealItem(itemId: string): MealItem | null {
  return readMealItems().find((i) => i.id === itemId) ?? null;
}

/**
 * The user set an item's amount: it's checked now, and remembered as their
 * usual portion (ISS-042) and, for an item measured in a katori, bowl, ladle
 * or glass, as a reading of that vessel's real size (ISS-058).
 */
export function updateMealItemGrams(itemId: string, grams: number): void {
  const items = readMealItems();
  const index = items.findIndex((i) => i.id === itemId);
  if (index === -1) return;
  const { review: _review, ...item } = items[index];
  items[index] = { ...item, grams };
  writeMealItems(items);
  recomputeMealTotals(item.mealId);
  rememberPortion(item.name.en, grams);
  if (item.portion) rememberUnitCorrection(item.id, item.portion, grams);
}

/** Light, medium or heavy oil for a dish (ISS-040): changes its fat, then the meal's totals. */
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
            grams: Math.round(item.grams * factor * 10) / 10,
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

export function deleteMealItem(itemId: string): void {
  const items = readMealItems();
  const item = items.find((i) => i.id === itemId);
  if (!item) return;
  writeMealItems(items.filter((i) => i.id !== itemId));
  recomputeMealTotals(item.mealId);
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
    const name = item.name.en.toLowerCase().trim().replace(/\s+/g, " ");
    if (!name) continue;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return counts;
}

export function resetMeals(): void {
  storage.delete(MEALS_KEY);
  storage.delete(MEAL_ITEMS_KEY);
}
