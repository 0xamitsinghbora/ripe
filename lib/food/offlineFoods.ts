import type { MealItemInput } from "@/shared/domain";
import buildPlanMealItemInput from "@/shared/nutrition/buildPlanMealItemInput";
import { INDIAN_FOOD_DATABASE, type FoodTemplate } from "@/shared/plans/regionalDatabases";

/**
 * Indian foods that work with no internet (ISS-025). The meal plan's own food
 * table ships inside the app with measured nutrients, so Quick log can find
 * and log dal, curd, roti, eggs or a banana in airplane mode.
 */

/** Everyday words for the same food, so "egg" finds "Boiled Eggs" and "curd" finds "Dahi". */
const ALIASES: Record<string, string> = {
  anda: "egg",
  eggs: "egg",
  dahi: "curd",
  yogurt: "curd",
  yoghurt: "curd",
  kela: "banana",
  chawal: "rice",
  daal: "dal",
  dhal: "dal",
  chapati: "roti",
  chapatti: "roti",
  phulka: "roti",
  doodh: "milk",
  chai: "chai",
};

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
    .map((w) => ALIASES[w] ?? w);

type Entry = { food: FoodTemplate; words: string[]; labelWords: string[]; label: string };

let entries: Entry[] | null = null;

function index(): Entry[] {
  if (entries) return entries;
  const seen = new Set<string>();
  entries = [];
  for (const food of INDIAN_FOOD_DATABASE) {
    if (seen.has(food.name)) continue;
    seen.add(food.name);
    entries.push({
      food,
      label: food.name,
      labelWords: words(food.label),
      words: [...new Set(words(`${food.name} ${food.label}`))],
    });
  }
  return entries;
}

/**
 * Foods matching what was typed, best first: every typed word must start a
 * word of the food's name (words no food has are skipped). Short labels that begin with the first
 * word come first, so plain foods lead: "curd" puts Dahi before Curd Rice.
 */
export function searchOfflineFoods(query: string, limit = 8): FoodTemplate[] {
  const all = index();
  // Words no food has ("mess dal", "1 katori curd") are left out of the match.
  const typed = words(query).filter((t) => all.some((e) => e.words.some((w) => w.startsWith(t))));
  if (typed.length === 0) return [];
  return all
    .filter((e) => typed.every((t) => e.words.some((w) => w.startsWith(t))))
    // The short label decides: "Curd" before "Curd Rice", "Banana" before "Raw Banana Poriyal".
    .map((e) => ({ e, first: e.labelWords[0]?.startsWith(typed[0]) ? 0 : 1, size: e.labelWords.length }))
    .sort((a, b) => a.first - b.first || a.size - b.size || a.e.label.length - b.e.label.length || a.e.label.localeCompare(b.e.label))
    .slice(0, limit)
    .map(({ e }) => e.food);
}

/** A meal item for the food at its usual portion (or the grams given). */
export function offlineFoodItem(food: FoodTemplate, id: string, grams = food.defaultGrams): MealItemInput {
  const f = grams / 100;
  const m = food.macrosPer100g;
  return buildPlanMealItemInput(
    { name: food.name, grams, macros: { protein: m.protein * f, fat: m.fat * f, carbs: m.carbs * f } },
    id
  );
}
