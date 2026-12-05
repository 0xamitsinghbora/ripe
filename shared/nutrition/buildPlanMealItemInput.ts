import type { FdcRawNutrients, Food, MealItemInput } from "../domain";
import type { DietPlanMealFood, Micronutrient } from "../plans";
import { nutrientsOf, toFdcRawNutrients } from "../plans/nutrients";
import { findPlanFoodTemplate, type FoodTemplate } from "../plans/regionalDatabases";
import buildMealItemInput from "./buildMealItemInput";
import { estimateAmino } from "./estimateAminoAcids";
import macrosToKcal from "./macrosToKcal";

const GOOD_SOURCE_FRACTION = 0.15;

/**
 * Per-100g FDC-normalized amounts (grams, plus IU for vitamin D) matching
 * `computeHealthScore`'s 15% Daily Value "good source" threshold.
 */
const RICH_IN_NUTRIENTS: Partial<Record<Micronutrient, Partial<FdcRawNutrients>>> = {
  iron: { ironFe: 0.018 * GOOD_SOURCE_FRACTION },
  calcium: { calciumCa: 1.3 * GOOD_SOURCE_FRACTION },
  potassium: { potassiumK: 4.7 * GOOD_SOURCE_FRACTION },
  magnesium: { magnesiumMg: 0.42 * GOOD_SOURCE_FRACTION },
  zinc: { zincZn: 0.011 * GOOD_SOURCE_FRACTION },
  folate: { folateDfe: 0.0004 * GOOD_SOURCE_FRACTION },
  b12: { vitaminB12: 0.0000024 * GOOD_SOURCE_FRACTION },
  vitA: { vitaminARae: 0.0009 * GOOD_SOURCE_FRACTION },
  vitC: { vitaminCTotalAscorbicAcid: 0.09 * GOOD_SOURCE_FRACTION },
  vitD: {
    vitaminDD2D3: 0.00002 * GOOD_SOURCE_FRACTION,
    vitaminDD2D3InternationalUnits: 800 * GOOD_SOURCE_FRACTION,
  },
  vitE: { vitaminEAlphaTocopherol: 0.015 * GOOD_SOURCE_FRACTION },
  vitK: { vitaminKPhylloquinone: 0.00012 * GOOD_SOURCE_FRACTION },
};

const round1 = (value: number) => Math.round(value * 10) / 10;

/**
 * Whether this plan food has measured nutrients (USDA SR Legacy). Those beat
 * a loose FDC text lookup, so such foods need no enrichment after logging.
 */
export function hasMeasuredPlanNutrients(foodName: string): boolean {
  const template = findPlanFoodTemplate(foodName);
  return !!template && !!nutrientsOf(template.name);
}

function estimateCholesterolGrams(foodName: string, template?: FoodTemplate): number {
  const lower = foodName.toLowerCase();
  if (template?.isEgg || /\begg\b|\bomelette\b|\bbhurji\b/.test(lower)) return 0.37;
  if (template?.isMeat || template?.isFishOrSeafood || /\bchicken\b|\bfish\b|\bsalmon\b|\btuna\b|\bmutton\b|\blamb\b|\bbeef\b|\bprawn\b|\bshrimp\b/.test(lower)) {
    return 0.07;
  }
  if (template?.isDairy || /\bpaneer\b|\bcurd\b|\bdahi\b|\byogurt\b|\bmilk\b|\bcheese\b|\bghee\b|\bbutter\b/.test(lower)) {
    return 0.02;
  }
  return 0;
}

/**
 * Converts a meal-plan food into a nutrient-complete `MealItemInput`.
 * Uses the regional food profile (with token-overlap fallback) and the plan
 * food's measured fatty acids, amino acids, vitamins and minerals, so quality
 * score, fiber, sugar, fat/protein subgroups and micronutrients update
 * immediately on log. Foods that match no plan food fall back to estimates.
 */
export default function buildPlanMealItemInput(
  food: DietPlanMealFood,
  id: string
): MealItemInput {
  const factor = food.grams > 0 ? 100 / food.grams : 1;
  const macroNutrients = {
    protein: round1(food.macros.protein * factor),
    fat: round1(food.macros.fat * factor),
    carbs: round1(food.macros.carbs * factor),
  };

  const template = findPlanFoodTemplate(food.name);
  const profile = template?.profile;

  const fiber =
    food.fiber !== undefined && Number.isFinite(food.fiber)
      ? round1(food.fiber * factor)
      : (profile?.fiber ?? (macroNutrients.carbs >= 5 ? round1(macroNutrients.carbs * 0.08) : 0));
  const sugar = profile?.sugar ?? (macroNutrients.carbs >= 5 ? round1(macroNutrients.carbs * 0.06) : 0);
  // FoodProfile stores sodium in mg per 100g; FdcRawNutrients / Micros / Nutrients use grams.
  const sodium = profile ? profile.sodium / 1000 : 0.15;

  const satFat = profile?.satFat ?? round1(macroNutrients.fat * 0.28);
  const unsaturatedFat = Math.max(0, macroNutrients.fat - satFat);
  const monounsaturatedFat = round1(unsaturatedFat * 0.55);
  const polyunsaturatedFat = round1(unsaturatedFat * 0.45);
  const cholesterol = estimateCholesterolGrams(food.name, template);

  const nutrients: FdcRawNutrients = {
    protein: macroNutrients.protein,
    totalLipidFat: macroNutrients.fat,
    carbohydrateByDifference: macroNutrients.carbs,
    fiberTotalDietary: fiber,
    sugarsTotal: sugar,
    sodiumNa: sodium,
    fattyAcidsTotalSaturated: satFat,
    fattyAcidsTotalMonounsaturated: monounsaturatedFat,
    fattyAcidsTotalPolyunsaturated: polyunsaturatedFat,
    fattyAcidsTotalTrans: 0,
    cholesterol,
    // Typical dietary protein ratios; measured values below replace these.
    leucine: estimateAmino("leucine", macroNutrients.protein),
    isoleucine: estimateAmino("isoleucine", macroNutrients.protein),
    valine: estimateAmino("valine", macroNutrients.protein),
    tryptophan: estimateAmino("tryptophan", macroNutrients.protein),
    // Light baseline electrolytes/trace minerals so non-richIn whole foods aren't zeroed out.
    potassiumK: 0.15,
    magnesiumMg: 0.02,
    calciumCa: 0.03,
    ironFe: 0.001,
    zincZn: 0.0008,
  };

  // Plan foods have measured values (USDA SR Legacy, see shared/plans/foodNutrients.ts):
  // they replace the estimates above, scaled to this food's macros when the
  // name only loosely matched a plan food. Fibre, sugar and sodium stay from
  // the profile, which counts cooking salt.
  const measured = template ? nutrientsOf(template.name) : undefined;
  if (template && measured) {
    Object.assign(nutrients, toFdcRawNutrients(measured, template.macrosPer100g, macroNutrients));
  } else {
    for (const micro of profile?.richIn ?? []) {
      Object.assign(nutrients, RICH_IN_NUTRIENTS[micro]);
    }
  }

  const record: Food = {
    identity: { source: "manual", id },
    name: { en: food.name },
    macroNutrients,
    nutrients,
  };

  const item = buildMealItemInput(record, food.grams);
  const plannedCalories = food.calories ?? macrosToKcal(food.macros);
  item.macrosPer100g.calories = Math.round(plannedCalories * factor);
  item.nutrientsPer100g.carbs.net = Math.max(0, item.nutrientsPer100g.carbs.net);
  return item;
}

function addScaledObject<T extends Record<string, number>>(
  acc: T,
  val: T,
  scale: number
): T {
  const out = { ...acc };
  for (const k of Object.keys(val) as (keyof T)[]) {
    out[k] = ((out[k] as number) + (val[k] as number) * scale) as T[keyof T];
  }
  return out;
}

/** Sources whose items carry measured nutrients (food composition tables). */
const MEASURED_SOURCES = new Set(["fdc", "ifct", "indb"]);

/**
 * Merges measured nutrient data returned by `/v1/analyze/text` (Indian food
 * tables or USDA FDC) into an existing plan `MealItemInput` while preserving
 * the meal plan's planned portion weight and macros/calories.
 */
export function mergeFdcNutrientsIntoPlanItem(
  localItem: MealItemInput,
  analyzedItems: MealItemInput[]
): MealItemInput {
  const fdcItems = analyzedItems.filter((item) =>
    MEASURED_SOURCES.has(item.foodIdentity.source)
  );
  if (fdcItems.length === 0) return localItem;

  const totalGrams = fdcItems.reduce((sum, item) => sum + item.grams, 0);
  if (totalGrams <= 0) return localItem;

  const per100gDivisor = totalGrams / 100;
  let scoreWeighted = 0;
  let scoreCalories = 0;

  let carbs = { total: 0, net: 0, fiber: 0, sugar: 0 };
  let fats = { total: 0, saturated: 0, monounsaturated: 0, polyunsaturated: 0, trans: 0, cholesterol: 0 };
  let protein = { total: 0, leucine: 0, isoleucine: 0, valine: 0, tryptophan: 0 };
  let vitamins = { a: 0, b12: 0, b9: 0, c: 0, d: 0, e: 0, k: 0 };
  let minerals = { sodium: 0, potassium: 0, magnesium: 0, calcium: 0, iron: 0, zinc: 0 };
  let other = { water: 0, caffeine: 0, alcohol: 0 };
  let fdcSodium = 0;

  for (const item of fdcItems) {
    const scale = item.grams / 100 / per100gDivisor;
    const itemCalories = item.macrosPer100g.calories * (item.grams / 100);
    scoreWeighted += item.microsPer100g.score * itemCalories;
    scoreCalories += itemCalories;
    fdcSodium += item.microsPer100g.sodium * scale;

    carbs = addScaledObject(carbs, item.nutrientsPer100g.carbs, scale);
    fats = addScaledObject(fats, item.nutrientsPer100g.fats, scale);
    protein = addScaledObject(protein, item.nutrientsPer100g.protein, scale);
    vitamins = addScaledObject(vitamins, item.nutrientsPer100g.vitamins, scale);
    minerals = addScaledObject(minerals, item.nutrientsPer100g.minerals, scale);
    other = addScaledObject(other, item.nutrientsPer100g.other, scale);
  }

  const fiber = carbs.fiber > 0 ? carbs.fiber : localItem.nutrientsPer100g.carbs.fiber;
  const sugar = carbs.sugar > 0 ? carbs.sugar : localItem.nutrientsPer100g.carbs.sugar;
  const score =
    scoreCalories > 0
      ? Math.round(scoreWeighted / scoreCalories)
      : localItem.microsPer100g.score;

  // FDC rows leave many nutrients unmeasured (Survey foods have no amino
  // acids, for instance): where FDC has nothing, keep the local value.
  const local = localItem.nutrientsPer100g;
  return {
    ...localItem,
    microsPer100g: {
      score,
      fiber,
      sugar,
      sodium: fdcSodium > 0 ? fdcSodium : localItem.microsPer100g.sodium,
    },
    nutrientsPer100g: {
      carbs: {
        total: localItem.macrosPer100g.carbs,
        net: Math.max(0, localItem.macrosPer100g.carbs - fiber),
        fiber,
        sugar,
      },
      fats: {
        ...preferNonZero(fats, local.fats),
        total: localItem.macrosPer100g.fat,
      },
      protein: {
        ...preferNonZero(protein, local.protein),
        total: localItem.macrosPer100g.protein,
      },
      vitamins: preferNonZero(vitamins, local.vitamins),
      minerals: {
        ...preferNonZero(minerals, local.minerals),
        sodium: fdcSodium > 0 ? fdcSodium : local.minerals.sodium,
      },
      other: preferNonZero(other, local.other),
    },
  };
}

/** Each field of `fdc` where it is above zero, otherwise `fallback`'s. */
function preferNonZero<T extends Record<string, number>>(fdc: T, fallback: T): T {
  const out = { ...fdc };
  for (const k of Object.keys(fallback) as (keyof T)[]) {
    if (!((out[k] as number) > 0)) out[k] = fallback[k];
  }
  return out;
}
