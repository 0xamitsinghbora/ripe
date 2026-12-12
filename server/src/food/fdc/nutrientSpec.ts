/**
 * The nutrient projection stored in the bundled FDC database.
 *
 * `FdcRawNutrients` declares ~250 fields because that is what the FDC API can
 * return, but only the keys below are ever read downstream:
 *
 * - `lib/food/getFoodNutrients.ts` (the nutrient screens)
 * - `lib/food/getFoodMicros.ts` (fiber / sugar / sodium summary)
 * - `lib/nutrition/computeHealthScore.ts` (Nutri-Score style scoring)
 * - `deriveMacros` below (protein / fat / carbs)
 *
 * Shipping only these keeps the bundled asset around a megabyte instead of ten.
 * Adding a key here is safe; it widens the asset and requires a rebuild.
 *
 * This module is imported by both the runtime and `scripts/food-db/build.ts`, so
 * the stored column order can never drift from the order used to read it. It
 * must therefore stay free of React Native and Node specifics.
 */

import type { FdcRawNutrients, MacroNutrients } from "../../../../shared/domain";

/**
 * Stored nutrient columns, in binary order.
 *
 * **Append only.** Reordering or removing an entry changes the meaning of every
 * stored row, so any edit other than appending must bump
 * `FDC_BINARY_FORMAT_VERSION` in `binary.ts`.
 */
export const NUTRIENT_COLUMNS = [
  // Macros and energy inputs
  "protein",
  "totalLipidFat",
  "totalFatNlea",
  "carbohydrateByDifference",
  "carbohydrateBySummation",
  "starch",
  "sugarsTotal",
  "totalSugars",
  "fiberTotalDietary",
  "water",
  // Fats
  "fattyAcidsTotalSaturated",
  "fattyAcidsTotalMonounsaturated",
  "fattyAcidsTotalPolyunsaturated",
  "fattyAcidsTotalTrans",
  "cholesterol",
  // Amino acids (the rest are appended below)
  "leucine",
  "isoleucine",
  "valine",
  "tryptophan",
  // Vitamins
  "vitaminARae",
  "vitaminAIu",
  "vitaminB12",
  "vitaminCTotalAscorbicAcid",
  "vitaminDD2D3",
  "vitaminDD2D3InternationalUnits",
  "vitaminEAlphaTocopherol",
  "vitaminKPhylloquinone",
  "folateTotal",
  "folateDfe",
  // Minerals
  "sodiumNa",
  "potassiumK",
  "magnesiumMg",
  "calciumCa",
  "ironFe",
  "zincZn",
  // Other
  "caffeine",
  "alcoholEthyl",
  // Appended for the full nutrient list (all essential amino acids, B vitamins,
  // trace minerals, sugars, fibre fractions, omega fatty acids).
  "histidine",
  "lysine",
  "methionine",
  "cystine",
  "phenylalanine",
  "tyrosine",
  "threonine",
  "thiamin",
  "riboflavin",
  "niacin",
  "pantothenicAcid",
  "vitaminB6",
  "biotin",
  "cholineTotal",
  "phosphorusP",
  "copperCu",
  "manganeseMn",
  "seleniumSe",
  "iodineI",
  "sucrose",
  "glucose",
  "fructose",
  "lactose",
  "maltose",
  "galactose",
  "fiberSoluble",
  "fiberInsoluble",
  "pufa182",
  "pufa183",
  "pufa205N3Epa",
  "pufa226N3Dha",
] as const satisfies readonly (keyof FdcRawNutrients)[];

export type NutrientColumn = (typeof NUTRIENT_COLUMNS)[number];

export const NUTRIENT_COLUMN_COUNT = NUTRIENT_COLUMNS.length;

/**
 * FDC nutrient id for each stored column.
 *
 * Kept as an explicit list because FDC has several ids for the same nutrient
 * (energy in kcal and kJ, for instance), so each column names the one it reads.
 */
export const NUTRIENT_COLUMN_IDS: Record<NutrientColumn, number> = {
  protein: 1003,
  totalLipidFat: 1004,
  totalFatNlea: 1085,
  carbohydrateByDifference: 1005,
  carbohydrateBySummation: 1050,
  starch: 1009,
  sugarsTotal: 1063,
  totalSugars: 2000,
  fiberTotalDietary: 1079,
  water: 1051,
  fattyAcidsTotalSaturated: 1258,
  fattyAcidsTotalMonounsaturated: 1292,
  fattyAcidsTotalPolyunsaturated: 1293,
  fattyAcidsTotalTrans: 1257,
  cholesterol: 1253,
  leucine: 1213,
  isoleucine: 1212,
  valine: 1219,
  tryptophan: 1210,
  vitaminARae: 1106,
  vitaminAIu: 1104,
  vitaminB12: 1178,
  vitaminCTotalAscorbicAcid: 1162,
  vitaminDD2D3: 1114,
  vitaminDD2D3InternationalUnits: 1110,
  vitaminEAlphaTocopherol: 1109,
  vitaminKPhylloquinone: 1185,
  folateTotal: 1177,
  folateDfe: 1190,
  sodiumNa: 1093,
  potassiumK: 1092,
  magnesiumMg: 1090,
  calciumCa: 1087,
  ironFe: 1089,
  zincZn: 1095,
  caffeine: 1057,
  alcoholEthyl: 1018,
  histidine: 1221,
  lysine: 1214,
  methionine: 1215,
  cystine: 1216,
  phenylalanine: 1217,
  tyrosine: 1218,
  threonine: 1211,
  thiamin: 1165,
  riboflavin: 1166,
  niacin: 1167,
  pantothenicAcid: 1170,
  vitaminB6: 1175,
  biotin: 1176,
  cholineTotal: 1180,
  phosphorusP: 1091,
  copperCu: 1098,
  manganeseMn: 1101,
  seleniumSe: 1103,
  iodineI: 1100,
  sucrose: 1010,
  glucose: 1011,
  fructose: 1012,
  lactose: 1013,
  maltose: 1014,
  galactose: 1075,
  fiberSoluble: 1082,
  fiberInsoluble: 1084,
  pufa182: 1269,
  pufa183: 1270,
  pufa205N3Epa: 1278,
  pufa226N3Dha: 1272,
};

/** Column index by FDC nutrient id, for the build script's hot loop. */
export const COLUMN_INDEX_BY_NUTRIENT_ID = new Map<number, number>(
  NUTRIENT_COLUMNS.map((column, index) => [NUTRIENT_COLUMN_IDS[column], index])
);

/**
 * Normalizes an FDC amount to grams.
 *
 * Mirrors `detailNutrients` in the old `mapUsdaFood`: milligrams and micrograms
 * become grams, everything else (IU in particular) passes through untouched.
 * `computeHealthScore` depends on this — its sodium bands are written as `0.09`
 * for 90 mg.
 */
export function normalizeToGrams(amount: number, unitName: string): number {
  const unit = unitName.trim().toLowerCase();
  if (unit === "mg") return amount / 1000;
  if (unit === "µg" || unit === "ug" || unit === "mcg") return amount / 1_000_000;
  return amount;
}

/**
 * Derives per-100g macros from a nutrient set.
 *
 * Identical to the old `detailMacros`, including the fallback that reconstructs
 * carbohydrate by summation when neither carbohydrate field is present — some
 * Foundation rows report sugars, starch and fiber but no total.
 */
export function deriveMacros(nutrients: FdcRawNutrients): MacroNutrients {
  const protein = nutrients.protein ?? 0;
  const fat = nutrients.totalLipidFat ?? nutrients.totalFatNlea ?? 0;

  let carbs =
    nutrients.carbohydrateByDifference ?? nutrients.carbohydrateBySummation;
  if (carbs === undefined) {
    const sugar = nutrients.sugarsTotal ?? nutrients.totalSugars ?? 0;
    const starch = nutrients.starch ?? 0;
    const fiber = nutrients.fiberTotalDietary ?? 0;
    carbs = Math.max(0, sugar + starch + fiber);
  }

  // Carbohydrate "by difference" is 100 minus water, protein, fat and ash, so
  // measurement slack can push it slightly below zero — "Chicken, breast, meat
  // and skin, raw" reports -0.4 g. The old API path forwarded that unchanged,
  // where it quietly subtracted calories from the meal. Clamping is a deliberate
  // divergence from the API's raw output.
  return {
    protein: Math.max(0, protein),
    fat: Math.max(0, fat),
    carbs: Math.max(0, carbs),
  };
}
