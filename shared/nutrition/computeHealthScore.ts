import type { FdcRawNutrients, MacroNutrients } from "../domain";
import { clamp } from "../math";
import macrosToKcal from "./macrosToKcal";

/**
 * Deterministic 1–100 health score computed from a food's per-100g nutrients.
 *
 * This replaces a per-food LLM call. A formula is the right tool here: it is
 * instant, free, offline, and — most importantly — consistent. The same food
 * always scores the same, so comparisons between foods and totals across a day
 * actually mean something.
 *
 * The structure follows the Nutri-Score approach: penalty points for energy
 * density, saturated fat, sugars and sodium, offset by credit for fiber,
 * protein and micronutrient density.
 */

/**
 * Counts how many thresholds a value has passed.
 *
 * @returns 0 when below every threshold, `thresholds.length` when above all.
 */
function ladder(value: number, thresholds: number[]): number {
  let points = 0;
  for (const threshold of thresholds) {
    if (value > threshold) points += 1;
  }
  return points;
}

/** kcal per 100 g. Nutri-Score energy bands, converted from kJ. */
const ENERGY_THRESHOLDS = [80, 160, 240, 320, 400, 480, 560, 640, 720, 800];

/** Saturated fat, g per 100 g. */
const SATURATED_FAT_THRESHOLDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** Total sugars, g per 100 g. */
const SUGAR_THRESHOLDS = [4.5, 9, 13.5, 18, 22.5, 27, 31, 36, 40, 45];

/**
 * Sodium, grams per 100 g.
 *
 * Note the unit: both the FDC build pipeline and `offExtractNutrients` normalize
 * every nutrient to grams, so a 90 mg band is 0.09 here. Reference daily values
 * below follow the same convention.
 */
const SODIUM_THRESHOLDS = [
  0.09, 0.18, 0.27, 0.36, 0.45, 0.54, 0.63, 0.72, 0.81, 0.9,
];

/** Dietary fiber, g per 100 g. */
const FIBER_THRESHOLDS = [0.9, 1.9, 2.8, 3.7, 4.7];

/** Protein, g per 100 g. */
const PROTEIN_THRESHOLDS = [1.6, 3.2, 4.8, 6.4, 8];

/**
 * Reference daily values used for micronutrient density. A food earns a point
 * per nutrient supplying at least 15% of the DV in 100 g, which is the
 * conventional threshold for "good source".
 */
export const DAILY_VALUES_G = {
  vitC: 0.09,
  vitA: 0.0009,
  vitD: 0.00002,
  vitE: 0.015,
  vitK: 0.00012,
  b12: 0.0000024,
  folate: 0.0004,
  calcium: 1.3,
  iron: 0.018,
  magnesium: 0.42,
  potassium: 4.7,
  zinc: 0.011,
} as const;

export const GOOD_SOURCE_FRACTION = 0.15;

const DAILY_VALUES: { amount: number; get: (n: FdcRawNutrients) => number }[] = [
  { amount: DAILY_VALUES_G.vitC, get: (n) => n.vitaminCTotalAscorbicAcid ?? 0 },
  { amount: DAILY_VALUES_G.vitA, get: (n) => n.vitaminARae ?? n.vitaminA ?? 0 },
  { amount: DAILY_VALUES_G.vitD, get: (n) => n.vitaminDD2D3 ?? 0 },
  { amount: DAILY_VALUES_G.vitE, get: (n) => n.vitaminEAlphaTocopherol ?? 0 },
  { amount: DAILY_VALUES_G.vitK, get: (n) => n.vitaminKPhylloquinone ?? 0 },
  { amount: DAILY_VALUES_G.b12, get: (n) => n.vitaminB12 ?? 0 },
  { amount: DAILY_VALUES_G.folate, get: (n) => n.folateDfe ?? n.folateTotal ?? 0 },
  { amount: DAILY_VALUES_G.calcium, get: (n) => n.calciumCa ?? 0 },
  { amount: DAILY_VALUES_G.iron, get: (n) => n.ironFe ?? 0 },
  { amount: DAILY_VALUES_G.magnesium, get: (n) => n.magnesiumMg ?? 0 },
  { amount: DAILY_VALUES_G.potassium, get: (n) => n.potassiumK ?? 0 },
  { amount: DAILY_VALUES_G.zinc, get: (n) => n.zincZn ?? 0 },
];

/** Micronutrient credit, 0 to 10, from the count of "good source" nutrients. */
function micronutrientPoints(nutrients: FdcRawNutrients): number {
  const goodSources = DAILY_VALUES.filter(
    ({ amount, get }) => get(nutrients) >= amount * GOOD_SOURCE_FRACTION
  ).length;
  // Six or more meaningful micronutrients in 100 g earns the full credit.
  return Math.min(10, Math.round((goodSources / 6) * 10));
}

/** Neutral score used when a food carries no usable nutrient data. */
export const DEFAULT_HEALTH_SCORE = 50;

/**
 * Computes a food's health score from its per-100g nutrients.
 *
 * @param nutrients Raw FDC nutrient set per 100 g.
 * @param macros Per-100g macros, used to derive energy.
 * @returns An integer from 1 (least healthy) to 100 (most healthy).
 */
export default function computeHealthScore(
  nutrients: FdcRawNutrients,
  macros: MacroNutrients
): number {
  // Derived from macros rather than the stored `energy` field, whose unit
  // varies between kcal and kJ across FDC rows.
  const kcal = macrosToKcal(macros);

  const hasData =
    kcal > 0 || macros.protein > 0 || macros.fat > 0 || macros.carbs > 0;
  if (!hasData) return DEFAULT_HEALTH_SCORE;

  const sugars = nutrients.sugarsTotal ?? nutrients.totalSugars ?? 0;

  const penalty =
    ladder(kcal, ENERGY_THRESHOLDS) +
    ladder(nutrients.fattyAcidsTotalSaturated ?? 0, SATURATED_FAT_THRESHOLDS) +
    ladder(sugars, SUGAR_THRESHOLDS) +
    ladder(nutrients.sodiumNa ?? 0, SODIUM_THRESHOLDS);

  const credit =
    ladder(nutrients.fiberTotalDietary ?? 0, FIBER_THRESHOLDS) +
    ladder(nutrients.protein ?? macros.protein, PROTEIN_THRESHOLDS) +
    micronutrientPoints(nutrients);

  // Trans fat has no safe intake level, so it is penalized outside the ladder.
  const transFatPenalty = (nutrients.fattyAcidsTotalTrans ?? 0) > 0.5 ? 8 : 0;

  const raw = 55 - penalty * 1.75 + credit * 2.25 - transFatPenalty;
  return clamp(Math.round(raw), 1, 100);
}
