import type { MealItem } from "@/shared/domain";
import { keepUnits } from "@/lib/ui/keepUnits";
import { ingredientConflicts, type DietaryPreference } from "@/shared/nutrition/ingredientConflicts";

/** Everyday protein, with roughly what it holds, smallest first. */
const FOODS = [
  { name: "a bowl of curd", contains: "curd", grams: 7 },
  { name: "a handful of roasted chana", contains: "chana", grams: 9 },
  { name: "2 boiled eggs", contains: "egg", grams: 12 },
  { name: "100 g of paneer", contains: "paneer", grams: 18 },
  { name: "a bowl of soya chunks", contains: "soya", grams: 25 },
  { name: "a piece of grilled chicken", contains: "chicken", grams: 30 },
];

type Food = (typeof FOODS)[number];

/** The smallest one or two foods that close the gap, else the two biggest. */
function foodsFor(gap: number, foods: Food[]): Food[] {
  const sum = (picked: Food[]) => picked.reduce((total, food) => total + food.grams, 0);
  const options = [
    ...foods.map((food) => [food]),
    ...foods.flatMap((a, i) => foods.slice(i + 1).map((b) => [a, b])),
  ].sort((a, b) => sum(a) - sum(b) || a.length - b.length);
  return options.find((picked) => sum(picked) >= gap) ?? options.at(-1) ?? [];
}

/** "45 g to go. A bowl of curd and 2 boiled eggs would do it." Only foods the user eats. */
export function proteinToGo(
  eaten: number,
  target: number,
  diet: DietaryPreference | undefined,
  allergies: readonly string[],
): string {
  const gap = Math.round(target - eaten);
  if (target <= 0) return "";
  if (gap <= 0) return "Target reached for today.";
  const allowed = FOODS.filter((food) => {
    const conflicts = ingredientConflicts(food.contains, diet, allergies);
    return conflicts.diet.length === 0 && conflicts.allergies.length === 0;
  });
  const picked = foodsFor(gap, allowed);
  if (picked.length === 0) return keepUnits(`${gap} g to go.`);
  const names = picked.map((food) => food.name).join(" and ");
  const total = picked.reduce((sum, food) => sum + food.grams, 0);
  const named = names[0].toUpperCase() + names.slice(1);
  return keepUnits(`${gap} g to go. ${named} ${total >= gap ? "would do it" : `would add about ${total} g`}.`);
}

/** The foods that gave the most protein, as grams a day over `days` logged days. */
export function topProteinSources(
  items: readonly Pick<MealItem, "name" | "grams" | "macrosPer100g">[],
  days: number,
  limit = 4,
): { name: string; gramsPerDay: number }[] {
  if (days <= 0) return [];
  const byName = new Map<string, { name: string; grams: number }>();
  for (const item of items) {
    const key = item.name.trim().toLowerCase();
    const found = byName.get(key) ?? { name: item.name, grams: 0 };
    found.grams += (item.macrosPer100g.protein * item.grams) / 100;
    byName.set(key, found);
  }
  return [...byName.values()]
    .map(({ name, grams }) => ({ name, gramsPerDay: Math.round(grams / days) }))
    .filter((source) => source.gramsPerDay > 0)
    .sort((a, b) => b.gramsPerDay - a.gramsPerDay || a.name.localeCompare(b.name))
    .slice(0, limit);
}
