import type { FdcRawNutrients } from "../../../../shared/domain";

/**
 * One food of the Indian food database (`data/food/india-foods.json`, built
 * by `npm run india-foods:build`).
 *
 * - `ifct`: ICMR-NIN Indian Food Composition Tables 2017, lab-analysed raw
 *   foods (grains, pulses, vegetables, fruits, milk, meat, fish...).
 * - `indb`: Indian Nutrient Databank (2024) standard recipes, computed from
 *   IFCT ingredients with cooking yield and nutrient retention factors.
 */
export type IndiaFood = {
  /** "ifct:A019", "indb:BFP144". */
  id: string;
  source: "ifct" | "indb";
  name: string;
  /** Regional names (IFCT): Hindi, Tamil, Bengali... */
  localNames?: string[];
  /** An INDB recipe is a dish as eaten; an IFCT food is an ingredient. */
  kind: "dish" | "ingredient";
  /**
   * Analysed raw or dry, before cooking (grains, pulses, meat, fish): not what
   * a plate holds, so only matched when the query says raw, dry or flour.
   */
  raw?: true;
  /** INDB's standard serving: its unit ("bowl", "piece") and grams. */
  servingUnit?: string;
  servingGrams?: number;
  /**
   * INDB recipes: share of the recipe's protein whose amino acids are
   * measured (IFCT, or a USDA stand-in). Amino acids are only stored at 0.5+.
   */
  aminoCoverage?: number;
  /**
   * INDB deep-fried recipes count the whole pan of frying oil as eaten. Set
   * where the build replaced it with the oil the food absorbs (see build.ts).
   */
  fryingOilAdjusted?: true;
  /**
   * INDB poha recipes omit soaking water for dry rice flakes (A011). Set
   * where the build restored the soaking water (see build.ts).
   */
  soakingWaterAdjusted?: true;
  /** Per 100 g edible portion, every amount in grams (as `FdcRawNutrients`). */
  nutrients: FdcRawNutrients;
};

export type IndiaFoodDatabase = {
  formatVersion: 1;
  builtAt: string;
  sources: Record<string, string>;
  foods: IndiaFood[];
};
