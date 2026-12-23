/**
 * Fiber/visible-fat targets, nutrient aggregation and rules, per-meal protein spread, and macro math helpers.
 */
import type { MacroNutrients } from "../../../../shared/domain";
import type { DietPlanMealFood } from "../../../../shared/plans";
import { addPlanNutrientsInPlace, emptyNutrients, FIBER_PER_1000_KCAL, LIFESTYLE_FIBER_PER_1000_KCAL, pairedAminoTargets, PLAN_NUTRIENTS, FOOD_SODIUM_MAX_MG, PREBIOTIC_MIN_G, type NutrientTargets, type PlanNutrientKey, type PlanNutrients } from "../../../../shared/plans/nutrients";
import { adaptationStateForWeek, rampedFiberBand, rampedFiberPer1000Kcal } from "../../../../shared/plans/adaptation";
import { FORTIFIABLE } from "../../../../shared/plans/foodNutrients";
import type { FoodTemplate } from "../../../../shared/plans/regionalDatabases";
import type { MealType } from "./mealArchetypes";
import { round1 } from "../../../../shared/math";
import { isOil } from "./mealEngineFoodFacts";
import macrosToKcal from "../../../../shared/nutrition/macrosToKcal";
import { foodNutrients } from "./mealEngineRequest";
import { FOCUS_MICRO_WEIGHT, INDIAN_VEG_FOCUS_MICROS } from "./mealEngineScoring";
import type { Item, MealViolation, NormalizedMealRequest } from "./mealEngineTypes";

// --- Protein spread ---------------------------------------------------------------------

/**
 * How evenly protein is spread over the day's meals, from 0 (by calories, like
 * carbs and fat) to 1 (the same in every meal, snacks too). A big protein
 * dose in one sitting brings gas and bloating for many people, and the body
 * builds muscle from protein spread over the day better than from one big
 * dose, so snacks carry more than their calorie share and the main meals less.
 */
export const PROTEIN_SPREAD = 0.5;
/** A meal may go this far over its protein share, and never has to stop below PROTEIN_MEAL_FREE_G. */
export const PROTEIN_MEAL_SLACK = 1.15;
/** Grams of protein any meal may have before its cap applies (a snack: half). */
export const PROTEIN_MEAL_FREE_G = 35;

/**
 * A meal's macro target: its share of the day's calories, with protein spread
 * more evenly (PROTEIN_SPREAD) and carbs making up the difference, so the
 * meal keeps its calories.
 */
export function mealTarget(
  day: MacroNutrients,
  calorieRatio: number,
  meals: number,
  proteinSpread = PROTEIN_SPREAD
): MacroNutrients {
  const t = scaleMacros(day, calorieRatio);
  const protein = day.protein * ((1 - proteinSpread) * calorieRatio + proteinSpread / meals);
  // Carbs give way first; if a small meal runs out of them, fat does.
  const carbs = t.carbs - (protein - t.protein);
  const fat = carbs < 0 ? Math.max(0, t.fat + (carbs * 4) / 9) : t.fat;
  return { protein, carbs: Math.max(0, carbs), fat };
}

/** The most protein a meal should have: a little over its share, so the day can't pile it into one plate. */
export function mealProteinCap(target: MacroNutrients, mealType: MealType, freeMaxG = PROTEIN_MEAL_FREE_G): number {
  const free = mealType === "snack" ? freeMaxG / 2 : freeMaxG;
  return Math.max(free, target.protein * PROTEIN_MEAL_SLACK);
}

// --- Fibre and gut health --------------------------------------------------------------

// The fibre band (a hard rule) lives in shared/plans/nutrients.ts, so the app reads the same limits.
export { fiberBand } from "../../../../shared/plans/nutrients";

export function baseFiberPer1000(req: Pick<NormalizedMealRequest, "lifestyleConditions">): number {
  return req.lifestyleConditions?.length ? LIFESTYLE_FIBER_PER_1000_KCAL : FIBER_PER_1000_KCAL;
}

export function effectiveFiberPer1000(req: Pick<NormalizedMealRequest, "lifestyleConditions" | "adaptationWeek">): number {
  return rampedFiberPer1000Kcal(baseFiberPer1000(req), adaptationStateForWeek(req.adaptationWeek ?? 4));
}

export function effectiveFiberBand(
  req: Pick<NormalizedMealRequest, "lifestyleConditions" | "adaptationWeek">,
  kcal: number
): { min: number; max: number } {
  return rampedFiberBand(kcal, baseFiberPer1000(req), adaptationStateForWeek(req.adaptationWeek ?? 4));
}

/** Grams of saturated fat a day at most: 10% of energy (ICMR-NIN 2020). */
export const sfaLimit = (kcal: number) => (kcal * 0.1) / 9;

/**
 * Cooking oil and ghee a day, grams: ICMR-NIN's My Plate (2024) has 27 g of
 * fats and oils in a 2,000 kcal day, scaled to the day's calories (20 g at least). Indian
 * plans only: their oil was double that (two tadkas and an oil side), and
 * their dishes' recipes say how much oil they hold.
 */
export const VISIBLE_FAT_PER_2000_KCAL = 27;
/** Never under 20 g, the bottom of ICMR-NIN's 20-30 g for adults: a small day's dals and sabzis still need their tadka. */
export const VISIBLE_FAT_MIN_G = 20;
export function visibleFatLimit(req: NormalizedMealRequest): number {
  return Math.max(VISIBLE_FAT_MIN_G, (kcalOf(req.targets) * VISIBLE_FAT_PER_2000_KCAL) / 2000);
}

/** Grams of cooking oil or ghee in 100 g of a food: all of a pure fat, else the oil its recipe is cooked in. */
export function visibleFatPer100g(food: FoodTemplate): number {
  if (isOil(food)) return food.macrosPer100g.fat;
  return Object.hasOwn(FORTIFIABLE, food.name) ? (FORTIFIABLE[food.name].oil ?? 0) : 0;
}

/** Grams of cooking oil and ghee in a sized day. */
export function dayVisibleFat(meals: readonly { items: readonly Item[] }[]): number {
  return meals.reduce((sum, m) => sum + m.items.reduce((s, it) => s + (visibleFatPer100g(it.food) * it.grams) / 100, 0), 0);
}

// --- Nutrient rules -----------------------------------------------------------------------

export const EAA_KEYS = ["histidine", "isoleucine", "leucine", "lysine", "threonine", "tryptophan", "valine"] as const;

/** Limits a day's foods must stay under: fat quality, added sugar, caffeine, and upper intake levels. */
export const LIMIT_KEYS: PlanNutrientKey[] = [
  "sodium", "sfa", "trans", "cholesterol", "omega6", "addedSugar", "caffeine",
  "vitD", "calcium", "iron", "zinc", "selenium", "copper", "iodine", "phosphorus",
];

/** A sized day's tracked nutrients. */
export function nutrientsOfItems(items: readonly Item[]): PlanNutrients {
  const nutrients = emptyNutrients();
  for (const it of items) addPlanNutrientsInPlace(nutrients, foodNutrients(it.food), it.grams);
  return nutrients;
}

/**
 * Hard nutrient rules: every essential amino acid reaches its need, nothing
 * passes its limit, and the foods leave room for cooking salt. Vitamins and
 * minerals short of their targets aren't rules (`shortfallOf` steers those):
 * some, like vitamin D, no diet of food alone reaches.
 */
export function nutrientRules(n: PlanNutrients, req: NormalizedMealRequest, targets: NutrientTargets): MealViolation[] {
  const out: MealViolation[] = [];
  for (const key of EAA_KEYS) {
    const min = targets[key]?.min;
    if (min !== undefined && n[key] < min) out.push(`${key} ${round2(n[key])} g, at least ${min} g`);
  }
  const paired = pairedAminoTargets({ ...req.person, kcal: kcalOf(req.targets) });
  if (n.methionine + n.cystine < paired.sulfur) out.push(`methionine + cystine ${round2(n.methionine + n.cystine)} g, at least ${paired.sulfur} g`);
  if (n.phenylalanine + n.tyrosine < paired.aromatic) {
    out.push(`phenylalanine + tyrosine ${round2(n.phenylalanine + n.tyrosine)} g, at least ${paired.aromatic} g`);
  }
  for (const key of LIMIT_KEYS) {
    if (key === "sodium" || (req.fasting && key === "sfa")) continue;
    const max = targets[key]?.max;
    if (max !== undefined && n[key] > max) out.push(`${PLAN_NUTRIENTS[key].label.toLowerCase()} ${round1(n[key])} ${PLAN_NUTRIENTS[key].unit}, at most ${max}`);
  }
  if (n.sodium > FOOD_SODIUM_MAX_MG) out.push(`sodium ${Math.round(n.sodium)} mg before cooking salt, at most ${FOOD_SODIUM_MAX_MG}`);
  // Omega-6 has a floor too: an essential fatty acid (2.5% of energy, WHO/FAO).
  const n6 = targets.omega6?.min;
  if (!req.fasting && n6 !== undefined && n.omega6 < n6) out.push(`omega-6 ${round1(n.omega6)} g, at least ${n6} g`);
  return out;
}

/** Vitamins, minerals and omega-3 ALA a food plan aims to reach (`shortfallOf`). */
export const SHORTFALL_KEYS: PlanNutrientKey[] = [
  "vitA", "vitD", "vitE", "vitK", "vitC", "thiamin", "riboflavin", "niacin", "pantothenic", "b6", "folate", "b12", "choline",
  "calcium", "iron", "magnesium", "phosphorus", "potassium", "zinc", "copper", "manganese", "selenium", "ala",
];

/**
 * How far a day falls short of its vitamin and mineral targets: the sum of
 * each one's missing share (0 when every target is met, 1 per nutrient with
 * none at all). Once the hard rules hold, the plan with less wins.
 */
export function shortfallOf(
  n: PlanNutrients,
  targets: NutrientTargets,
  focus = false,
  prebioticMinG = PREBIOTIC_MIN_G,
  skinMicros?: ReadonlySet<PlanNutrientKey>,
): number {
  let total = 0;
  for (const key of SHORTFALL_KEYS) {
    const min = targets[key]?.min;
    if (!min) continue;
    const w = (focus && INDIAN_VEG_FOCUS_MICROS.has(key)) || skinMicros?.has(key) ? FOCUS_MICRO_WEIGHT : 1;
    total += w * Math.max(0, 1 - n[key] / min);
  }
  // The established prebiotics (inulin, FOS, GOS), by the gram.
  total += Math.max(0, 1 - (n.inulin + n.gos) / prebioticMinG);
  // Manganese's upper level (11 mg, IOM) is the most a Western diet was seen
  // to hold, not a harm seen from food (EFSA set none), and soy-heavy vegan
  // days often pass it. So it only decides between days that already meet
  // every rule and macro: steering foods or portions by it cost protein.
  const mn = targets.manganese?.max;
  if (mn) total += Math.max(0, n.manganese / mn - 1);
  return total;
}

// --- Helpers -----------------------------------------------------------------------------

export const kcalOf = macrosToKcal;

export function scaleMacros(m: MacroNutrients, ratio: number): MacroNutrients {
  return { protein: m.protein * ratio, carbs: m.carbs * ratio, fat: m.fat * ratio };
}

export function sumFoods(foods: DietPlanMealFood[]): MacroNutrients & { calories: number } {
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  let calories = 0;
  for (const f of foods) {
    protein += f.macros.protein;
    carbs += f.macros.carbs;
    fat += f.macros.fat;
    calories += f.calories ?? Math.round(kcalOf(f.macros));
  }
  return { protein: round1(protein), carbs: round1(carbs), fat: round1(fat), calories };
}

export function signature(names: string[]): string {
  return names
    .map((n) => n.toLowerCase())
    .sort()
    .join("|");
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
