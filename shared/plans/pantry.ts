import type { PantryStaple } from "../domain";
import { FOOD_GROCERIES } from "./foodGroceries";

export type PantryCategory = "atta_grains" | "rice" | "dals" | "oils";

export const PANTRY_CATEGORY_ORDER: readonly PantryCategory[] = ["atta_grains", "rice", "dals", "oils"];

export const PANTRY_SECTIONS: Record<PantryCategory, readonly PantryStaple[]> = {
  atta_grains: ["atta", "millets", "besan", "oats"],
  rice: ["white_rice", "brown_rice"],
  dals: ["toor_dal", "moong_dal", "masoor_dal", "chana", "rajma"],
  oils: ["mustard_oil", "groundnut_oil", "coconut_oil", "sesame_oil", "ghee", "olive_oil"],
};

/** Exact grocery names from `FOOD_GROCERIES` tied to each pantry staple. */
const STAPLE_GROCERIES: Record<PantryStaple, readonly string[]> = {
  atta: ["Atta (whole wheat flour)", "Whole wheat bread"],
  millets: ["Jowar flour", "Millet flour (bajra / ragi)"],
  besan: ["Besan (gram flour)"],
  oats: ["Oats"],
  white_rice: ["Rice"],
  brown_rice: ["Brown rice"],
  toor_dal: ["Toor / arhar dal"],
  moong_dal: ["Moong dal", "Moong sprouts"],
  masoor_dal: ["Masoor dal"],
  chana: ["Kabuli chana"],
  rajma: ["Rajma"],
  mustard_oil: ["Mustard oil"],
  groundnut_oil: ["Groundnut oil"],
  coconut_oil: ["Coconut oil"],
  sesame_oil: ["Sesame (til) oil"],
  ghee: ["Ghee"],
  olive_oil: ["Olive oil"],
};

const OIL_STAPLES: ReadonlySet<PantryStaple> = new Set([
  "mustard_oil",
  "groundnut_oil",
  "coconut_oil",
  "sesame_oil",
  "olive_oil",
]);

const GROCERY_TO_STAPLE = new Map<string, PantryStaple>(
  Object.entries(STAPLE_GROCERIES).flatMap(([staple, names]) =>
    names.map((name) => [name.toLowerCase(), staple as PantryStaple] as const)
  )
);

/**
 * Whether a planned dish relies directly on one of the user's home pantry
 * staples (ISS-073). Matches the specific ingredient (e.g. Mustard oil or
 * Toor / arhar dal), never generic "Cooking oil", so preferred oils beat alternatives.
 */
export function foodMatchesPantry(foodName: string, staples: ReadonlySet<PantryStaple>): boolean {
  if (staples.size === 0 || !Object.hasOwn(FOOD_GROCERIES, foodName)) return false;
  return FOOD_GROCERIES[foodName].some(([grocery]) => {
    const staple = GROCERY_TO_STAPLE.get(grocery.toLowerCase());
    return staple !== undefined && staples.has(staple);
  });
}

/**
 * Whether a shopping list grocery item is already covered by the user's home
 * pantry staples (ISS-073). Generic "Cooking oil" counts when any cooking oil
 * staple is marked as stocked at home.
 */
export function isPantryGrocery(groceryName: string, staples: readonly PantryStaple[] | undefined): boolean {
  if (!staples || staples.length === 0) return false;
  const set = new Set(staples);
  const key = groceryName.trim().toLowerCase();
  const staple = GROCERY_TO_STAPLE.get(key);
  if (staple && set.has(staple)) return true;
  if (key === "cooking oil") {
    return staples.some((s) => OIL_STAPLES.has(s));
  }
  return false;
}
