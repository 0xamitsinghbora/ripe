import type { MealItemInput } from "@/shared/domain";
import { canonicalWord } from "@/shared/food/foodNames";
import { foodUnit, toGrams, toUnitAmount } from "@/shared/food/foodUnits";
import buildPlanMealItemInput from "@/shared/nutrition/buildPlanMealItemInput";
import { INDIAN_FOOD_DATABASE, type FoodTemplate } from "@/shared/plans/regionalDatabases";

/**
 * Indian foods that work with no internet. The meal plan's own food
 * table ships inside the app with measured nutrients, so Quick log can find
 * and log dal, curd, roti, eggs or a banana in airplane mode.
 */

/** Each word as typed and in the spelling the server uses ("anda" → "egg", "aloo" → "potato"). */
const forms = (word: string) => [...new Set([word, canonicalWord(word)])];

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);

const hasWord = (foodWords: string[], typed: string) =>
  forms(typed).some((form) => foodWords.some((w) => w.startsWith(form)));

type Entry = { food: FoodTemplate; words: string[]; firstWord: string[]; labelSize: number; label: string };

let entries: Entry[] | null = null;

function index(): Entry[] {
  if (entries) return entries;
  const seen = new Set<string>();
  entries = [];
  for (const food of INDIAN_FOOD_DATABASE) {
    if (seen.has(food.name)) continue;
    seen.add(food.name);
    const labelWords = words(food.label);
    entries.push({
      food,
      label: food.name,
      firstWord: labelWords.slice(0, 1).flatMap(forms),
      labelSize: labelWords.length,
      words: [...new Set(words(`${food.name} ${food.label}`).flatMap(forms))],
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
  const typed = words(query).filter((t) => all.some((e) => hasWord(e.words, t)));
  if (typed.length === 0) return [];
  return all
    .filter((e) => typed.every((t) => hasWord(e.words, t)))
    // The short label decides: "Curd" before "Curd Rice", "Banana" before "Raw Banana Poriyal".
    .map((e) => ({ e, first: hasWord(e.firstWord, typed[0]) ? 0 : 1, size: e.labelSize }))
    .sort((a, b) => a.first - b.first || a.size - b.size || a.e.label.length - b.e.label.length || a.e.label.localeCompare(b.e.label))
    .slice(0, limit)
    .map(({ e }) => e.food);
}

/** The usual portion, in whole pieces for food that's counted: 2 rotis, never 2.5. */
export function usualPortionGrams(food: Pick<FoodTemplate, "name" | "defaultGrams">): number {
  const unit = foodUnit(food.name);
  if (unit.unit !== "piece" && unit.unit !== "slice") return food.defaultGrams;
  return toGrams(unit, Math.max(1, Math.floor(toUnitAmount(unit, food.defaultGrams))));
}

/** A meal item for the food at its usual portion (or the grams given). */
export function offlineFoodItem(food: FoodTemplate, id: string, grams = usualPortionGrams(food)): MealItemInput {
  const f = grams / 100;
  const m = food.macrosPer100g;
  return buildPlanMealItemInput(
    { name: food.name, grams, macros: { protein: m.protein * f, fat: m.fat * f, carbs: m.carbs * f } },
    id
  );
}
