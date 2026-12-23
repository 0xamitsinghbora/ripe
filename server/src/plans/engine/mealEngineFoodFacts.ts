import type { IndianRegion } from "../../../../shared/domain";
import macrosToKcal from "../../../../shared/nutrition/macrosToKcal";
import type { FoodAisle } from "../../../../shared/plans";
import type { FoodCategory, FoodTemplate } from "../../../../shared/plans/regionalDatabases";

export const kcalPer100 = (f: FoodTemplate) => macrosToKcal(f.macrosPer100g);

/** Poultry and red meat; protein-category foods that aren't fish or eggs count too. */
export const isMeatFood = (f: FoodTemplate) =>
  f.isMeat === true || (f.category === "protein" && !f.isFishOrSeafood && !f.isEgg);

export const isOil = (f: FoodTemplate) => f.macrosPer100g.fat >= 90;

/** Live cultures: dahi, yogurt, kimchi, kanji. */
export const isProbiotic = (f: FoodTemplate) => f.profile.gut.includes("probiotic");

/** Sweet foods (yogurt, peanut butter) and savory ones (eggs, curries, tortillas) don't share a meal. */
export const tasteOf = (f: FoodTemplate): "sweet" | "savory" | "neutral" =>
  f.taste ?? (f.category === "protein" || f.category === "plant_protein" || f.category === "veg" ? "savory" : "neutral");

/**
 * A cooking oil of other parts of India only (mustard oil for a South Indian
 * plan). Oils are interchangeable, so these are left out, not just scored
 * down: ghee and the region's own oils are always there to take their place.
 */
export const isOtherRegionsOil = (f: FoodTemplate, region: IndianRegion | undefined) =>
  region !== undefined && isOil(f) && f.regions !== undefined && !f.regions.includes(region);

/** Foods that are normal to eat at more than one meal: grains and cooking oil. */
export const isStaple = (f: FoodTemplate) =>
  isOil(f) || (f.category === "grain" && (f.profile.flavors.length === 0 || Boolean(f.fastingOnly)));

/** "Steamed Sweet Potato (Yaki-Imo)" -> "Steamed Sweet Potato". */
export const shortName = (name: string) => name.replace(/\s*\(.*?\)/g, "").trim();

/**
 * Main ingredients that make two Indian dishes feel like the same meal again:
 * palak paneer at lunch and paneer bhurji at dinner, or palak twice. Matched
 * on the food's name. Chaas and curd rice aren't curd here: in much of India
 * buttermilk with every meal, or curd rice beside a bowl of dahi, is normal.
 */
const MAIN_INGREDIENTS: readonly [key: string, pattern: RegExp][] = [
  ["paneer", /\bpaneer\b/],
  ["palak", /\b(?:palak|spinach|saag)\b/],
  // Tofu is soy too: soya chunks at lunch and tofu at dinner is soy twice.
  ["soya", /\b(?:soya?|tofu)\b/],
  ["egg", /\b(?:eggs?|anda)\b/],
  ["chicken", /\bchicken\b/],
  ["fish", /\b(?:fish|rohu|surmai|prawns?|shrimp)\b/],
  ["chana", /\b(?:chole|chana|chickpeas?)\b/],
  ["rajma", /\b(?:rajma|kidney beans?)\b/],
  ["moong", /\bmoong\b/],
  ["curd", /\b(?:curd|dahi|yogh?urt)\b(?! rice)/],
];

/** A food's main ingredients (see MAIN_INGREDIENTS); empty for most foods. */
export function mainIngredients(food: FoodTemplate): string[] {
  const name = food.name.toLowerCase();
  return MAIN_INGREDIENTS.filter(([, pattern]) => pattern.test(name)).map(([key]) => key);
}

/**
 * Whether `food` shares a main ingredient with any of `others`. Only the
 * Indian list is checked. Plain staples (roti, rice, oil) have none, so they
 * repeat freely; a moong chilla still counts as moong.
 */
export function sharesIngredient(food: FoodTemplate, others: readonly FoodTemplate[]): boolean {
  const mine = mainIngredients(food);
  if (mine.length === 0) return false;
  return others.some((o) => o !== food && mainIngredients(o).some((k) => mine.includes(k)));
}

/**
 * Soy (soya chunks, keema, soy nuts, tofu) in at most this many of an Indian
 * day's meals. Sharing an ingredient is only scored down, and vegan days kept
 * reaching for soy at three or four meals out of five: pulses,
 * chana, rajma, sprouts and besan take the other slots.
 */
export const MAX_SOY_MEALS = 2;

export const isSoy = (f: FoodTemplate) => mainIngredients(f).includes("soya");

/** Meals with a soy food in them. */
export function soyMeals(meals: readonly (readonly FoodTemplate[])[]): number {
  return meals.filter((foods) => foods.some(isSoy)).length;
}

export const AISLE: Record<FoodCategory, FoodAisle> = {
  protein: "protein",
  plant_protein: "protein",
  dairy: "dairy",
  grain: "grain",
  veg: "veg",
  fruit: "fruit",
  fat: "fat",
  beverage: "other",
};

/**
 * How well a food matches the user's region: 1 for their region, 0 when it
 * has no region tag, -1 for another region's dish. Uncommon staples (`regions: []`
 * like brown rice) are -1 for everyone, so roti and white rice come first.
 */
export function regionFit(food: FoodTemplate, region: IndianRegion | undefined): number {
  if (food.regions?.length === 0) return -1;
  if (!region || !food.regions) return 0;
  return food.regions.includes(region) ? 1 : -1;
}
