import { storage } from "../../storage/mmkv";
import { fillMissingAminoAcids } from "@/shared/nutrition/estimateAminoAcids";
import generateId from "../id";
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
  backfillAminoAcids();
  return readArray<Meal>(MEALS_KEY);
}

function writeMeals(meals: Meal[]): void {
  writeArray(MEALS_KEY, meals);
}

function readMealItems(): MealItem[] {
  backfillAminoAcids();
  return readArray<MealItem>(MEAL_ITEMS_KEY);
}

function writeMealItems(items: MealItem[]): void {
  writeArray(MEAL_ITEMS_KEY, items);
}

// --- Amino acids --------------------------------------------------------------

/** An item with its amino acids estimated from protein when none were measured. */
function withAminoAcids<T extends Pick<MealItem, "nutrientsPer100g">>(item: T): T {
  const protein = fillMissingAminoAcids(item.nutrientsPer100g.protein);
  return protein === item.nutrientsPer100g.protein
    ? item
    : { ...item, nutrientsPer100g: { ...item.nutrientsPer100g, protein } };
}

const AMINO_BACKFILL_KEY = "meal_items_amino_backfill_v1";
let aminoBackfillChecked = false;

/**
 * One-off: items logged before amino acids were estimated hold zeros for
 * them. Fill those and recompute their meals' totals.
 */
export function backfillAminoAcids(): void {
  if (aminoBackfillChecked) return;
  aminoBackfillChecked = true;
  if (storage.getBoolean(AMINO_BACKFILL_KEY)) return;

  const items = readArray<MealItem>(MEAL_ITEMS_KEY);
  const changed = new Set<string>();
  const next = items.map((item) => {
    const filled = withAminoAcids(item);
    if (filled !== item) changed.add(item.mealId);
    return filled;
  });
  if (changed.size > 0) {
    writeMealItems(next);
    for (const mealId of changed) recomputeMealTotals(mealId);
  }
  storage.set(AMINO_BACKFILL_KEY, true);
}

// --- Totals -----------------------------------------------------------------

const emptyMacros: Macros = { calories: 0, protein: 0, fat: 0, carbs: 0 };
const emptyMicros: Micros = { score: 0, fiber: 0, sugar: 0, sodium: 0 };
const emptyNutrients: Nutrients = {
  carbs: { total: 0, net: 0, fiber: 0, sugar: 0 },
  fats: {
    total: 0,
    saturated: 0,
    monounsaturated: 0,
    polyunsaturated: 0,
    trans: 0,
    cholesterol: 0,
  },
  protein: { total: 0, leucine: 0, isoleucine: 0, valine: 0, tryptophan: 0 },
  vitamins: { a: 0, b12: 0, b9: 0, c: 0, d: 0, e: 0, k: 0 },
  minerals: { sodium: 0, potassium: 0, magnesium: 0, calcium: 0, iron: 0, zinc: 0 },
  other: { water: 0, caffeine: 0, alcohol: 0 },
};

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
  let totalNutrients = clone(emptyNutrients);
  let weightedScore = 0;
  let scoreCalories = 0;

  for (const item of items) {
    const factor = item.grams / 100;
    const itemCalories = item.macrosPer100g.calories * factor;
    totalMacros = addScaled(totalMacros, item.macrosPer100g, factor);
    totalMicros = addScaled(totalMicros, item.microsPer100g, factor);
    totalNutrients = addScaled(totalNutrients, item.nutrientsPer100g, factor);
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
    mealType: params.mealType,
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
    ...withAminoAcids(input),
    id: generateId(),
    mealId,
  }));
  writeMealItems([...others, ...newItems]);
  recomputeMealTotals(mealId);
}

export function getMealItem(itemId: string): MealItem | null {
  return readMealItems().find((i) => i.id === itemId) ?? null;
}

export function updateMealItemGrams(itemId: string, grams: number): void {
  const items = readMealItems();
  const index = items.findIndex((i) => i.id === itemId);
  if (index === -1) return;
  const mealId = items[index].mealId;
  items[index] = { ...items[index], grams };
  writeMealItems(items);
  recomputeMealTotals(mealId);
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
      item.mealId === mealId ? { ...item, grams: Math.round(item.grams * factor * 10) / 10 } : item,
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

export function resetMeals(): void {
  storage.delete(MEALS_KEY);
  storage.delete(MEAL_ITEMS_KEY);
}
