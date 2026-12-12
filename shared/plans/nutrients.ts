/**
 * Nutrients plan foods track beyond protein, carbs, fat and fibre, with the
 * daily targets a plan is measured against.
 *
 * Amounts come from `FOOD_NUTRIENTS` (generated from USDA SR Legacy, see
 * server/scripts/plan-nutrients). Fibre stays on each food's hand-written
 * `profile`. Sodium is what the ingredients hold without cooking salt: a plan
 * gives the day's salt as its own allowance (`saltAllowance`), so how much
 * salt goes in is the cook's choice, not a guess.
 *
 * Targets are for healthy adults, from ICMR-NIN "Nutrient Requirements for
 * Indians" (2020) where it sets one, otherwise WHO/FAO (amino acids, fatty
 * acids) or the US DRIs (choline, pantothenic acid). They are daily amounts;
 * the plan's foods are what a day's meals hold.
 */

import type { FdcRawNutrients, MacroNutrients, MenopauseStage } from "../domain";
import { FOOD_NUTRIENTS } from "./foodNutrients";

export type NutrientGroup = "carbs" | "fiber" | "fats" | "aminoAcids" | "vitamins" | "minerals" | "other";

export type NutrientInfo = {
  group: NutrientGroup;
  unit: "g" | "mg" | "µg";
  label: string;
  /**
   * Set where USDA measures the nutrient for too few foods and most values are
   * estimates (food-group shares, published ranges): shown with "≈".
   */
  estimated?: true;
};

export const PLAN_NUTRIENTS = {
  // Carbohydrates beyond the total (fibre is tracked on its own)
  sugar: { group: "carbs", unit: "g", label: "Sugars" },
  sucrose: { group: "carbs", unit: "g", label: "Sucrose" },
  glucose: { group: "carbs", unit: "g", label: "Glucose" },
  fructose: { group: "carbs", unit: "g", label: "Fructose" },
  lactose: { group: "carbs", unit: "g", label: "Lactose" },
  maltose: { group: "carbs", unit: "g", label: "Maltose" },
  galactose: { group: "carbs", unit: "g", label: "Galactose" },
  addedSugar: { group: "carbs", unit: "g", label: "Added sugar" },
  starch: { group: "carbs", unit: "g", label: "Starch" },
  // Fibre fractions and the fibres gut bacteria ferment
  solubleFiber: { group: "fiber", unit: "g", label: "Soluble fibre", estimated: true },
  insolubleFiber: { group: "fiber", unit: "g", label: "Insoluble fibre", estimated: true },
  inulin: { group: "fiber", unit: "g", label: "Inulin and FOS", estimated: true },
  gos: { group: "fiber", unit: "g", label: "Galacto-oligosaccharides (GOS)", estimated: true },
  resistantStarch: { group: "fiber", unit: "g", label: "Resistant starch", estimated: true },
  betaGlucan: { group: "fiber", unit: "g", label: "Beta-glucan", estimated: true },
  // Fats
  sfa: { group: "fats", unit: "g", label: "Saturated fat" },
  mufa: { group: "fats", unit: "g", label: "Monounsaturated fat" },
  pufa: { group: "fats", unit: "g", label: "Polyunsaturated fat" },
  omega6: { group: "fats", unit: "g", label: "Omega-6 (linoleic acid)" },
  ala: { group: "fats", unit: "g", label: "Omega-3 ALA" },
  epa: { group: "fats", unit: "g", label: "Omega-3 EPA" },
  dha: { group: "fats", unit: "g", label: "Omega-3 DHA" },
  trans: { group: "fats", unit: "g", label: "Trans fat" },
  cholesterol: { group: "fats", unit: "mg", label: "Cholesterol" },
  // Essential amino acids
  histidine: { group: "aminoAcids", unit: "g", label: "Histidine" },
  isoleucine: { group: "aminoAcids", unit: "g", label: "Isoleucine" },
  leucine: { group: "aminoAcids", unit: "g", label: "Leucine" },
  lysine: { group: "aminoAcids", unit: "g", label: "Lysine" },
  methionine: { group: "aminoAcids", unit: "g", label: "Methionine" },
  cystine: { group: "aminoAcids", unit: "g", label: "Cystine" },
  phenylalanine: { group: "aminoAcids", unit: "g", label: "Phenylalanine" },
  tyrosine: { group: "aminoAcids", unit: "g", label: "Tyrosine" },
  threonine: { group: "aminoAcids", unit: "g", label: "Threonine" },
  tryptophan: { group: "aminoAcids", unit: "g", label: "Tryptophan" },
  valine: { group: "aminoAcids", unit: "g", label: "Valine" },
  // Vitamins
  vitA: { group: "vitamins", unit: "µg", label: "Vitamin A (RAE)" },
  vitD: { group: "vitamins", unit: "µg", label: "Vitamin D" },
  vitE: { group: "vitamins", unit: "mg", label: "Vitamin E" },
  vitK: { group: "vitamins", unit: "µg", label: "Vitamin K" },
  vitC: { group: "vitamins", unit: "mg", label: "Vitamin C" },
  thiamin: { group: "vitamins", unit: "mg", label: "Thiamin (B1)" },
  riboflavin: { group: "vitamins", unit: "mg", label: "Riboflavin (B2)" },
  niacin: { group: "vitamins", unit: "mg", label: "Niacin (B3)" },
  pantothenic: { group: "vitamins", unit: "mg", label: "Pantothenic acid (B5)" },
  b6: { group: "vitamins", unit: "mg", label: "Vitamin B6" },
  folate: { group: "vitamins", unit: "µg", label: "Folate (DFE)" },
  b12: { group: "vitamins", unit: "µg", label: "Vitamin B12" },
  choline: { group: "vitamins", unit: "mg", label: "Choline" },
  // Minerals
  calcium: { group: "minerals", unit: "mg", label: "Calcium" },
  iron: { group: "minerals", unit: "mg", label: "Iron" },
  magnesium: { group: "minerals", unit: "mg", label: "Magnesium" },
  phosphorus: { group: "minerals", unit: "mg", label: "Phosphorus" },
  potassium: { group: "minerals", unit: "mg", label: "Potassium" },
  zinc: { group: "minerals", unit: "mg", label: "Zinc" },
  copper: { group: "minerals", unit: "mg", label: "Copper" },
  manganese: { group: "minerals", unit: "mg", label: "Manganese" },
  selenium: { group: "minerals", unit: "µg", label: "Selenium" },
  iodine: { group: "minerals", unit: "µg", label: "Iodine" },
  sodium: { group: "minerals", unit: "mg", label: "Sodium" },
  // Other
  caffeine: { group: "other", unit: "mg", label: "Caffeine" },
  water: { group: "other", unit: "g", label: "Water" },
} as const satisfies Record<string, NutrientInfo>;

export type PlanNutrientKey = keyof typeof PLAN_NUTRIENTS;
export const PLAN_NUTRIENT_KEYS = Object.keys(PLAN_NUTRIENTS) as PlanNutrientKey[];

/** Amounts in each nutrient's unit (`PLAN_NUTRIENTS`), per 100 g of a food or for a whole day. */
export type PlanNutrients = Record<PlanNutrientKey, number>;

/** A plan food's tracked nutrients per 100 g, by `FoodTemplate.name`. */
export function nutrientsOf(foodName: string): PlanNutrients | undefined {
  return FOOD_NUTRIENTS[foodName];
}

export const emptyNutrients = (): PlanNutrients =>
  Object.fromEntries(PLAN_NUTRIENT_KEYS.map((k) => [k, 0])) as PlanNutrients;

/** Adds `per100g` scaled to `grams` into `into`. */
export function addNutrients(into: PlanNutrients, per100g: PlanNutrients, grams: number): void {
  const f = grams / 100;
  for (const k of PLAN_NUTRIENT_KEYS) into[k] += per100g[k] * f;
}

/** Rounds every amount to 3 significant figures (keeps synced plans small). */
export function roundNutrients(n: PlanNutrients): PlanNutrients {
  const out = {} as PlanNutrients;
  for (const k of PLAN_NUTRIENT_KEYS) out[k] = Number(n[k].toPrecision(3));
  return out;
}

// --- Fibre -------------------------------------------------------------------------

/** Grams of fibre to aim for: 14 g per 1000 kcal (about ICMR-NIN's 30 g per 2000 kcal). */
export const FIBER_PER_1000_KCAL = 14;
export const LIFESTYLE_FIBER_PER_1000_KCAL = 16;
/**
 * Past twice the target, fibre brings bloating and cuts mineral absorption
 * rather than adding benefit. The cap scales with calories: someone eating
 * 3200 kcal of legumes and whole grains tolerates more than someone on 1400.
 */
const FIBER_MAX_RATIO = 2;

/** The day's fibre limits (a hard rule for plans): at least the target, at most twice it. */
export function fiberBand(kcal: number, per1000Kcal = FIBER_PER_1000_KCAL): { min: number; max: number } {
  const min = (per1000Kcal * kcal) / 1000;
  return { min, max: min * FIBER_MAX_RATIO };
}

// --- Targets ----------------------------------------------------------------------

/** A daily range: at least `min`, at most `max` (either may be absent). */
export type NutrientRange = { min?: number; max?: number };
export type NutrientTargets = Partial<Record<PlanNutrientKey, NutrientRange>>;

export type TargetPerson = {
  sex?: "male" | "female";
  /** Kilograms; amino acid needs scale with it. */
  weightKg?: number;
  /** The day's calories; fat limits are shares of them. */
  kcal: number;
  menopauseStage?: MenopauseStage;
};

/**
 * ICMR-NIN 2020 RDAs for sedentary adults (men, women). When sex is unknown
 * the higher of the two is used, so a plan errs towards enough.
 */
const RDA: Partial<Record<PlanNutrientKey, [male: number, female: number]>> = {
  vitA: [1000, 840],
  vitD: [15, 15],
  vitE: [10, 7.5],
  vitK: [55, 55],
  vitC: [80, 65],
  thiamin: [1.4, 1.4],
  riboflavin: [2.0, 1.9],
  niacin: [14, 11],
  b6: [1.9, 1.9],
  folate: [300, 220],
  b12: [2.5, 2.5],
  // Not set by ICMR: US adequate intakes.
  pantothenic: [5, 5],
  choline: [550, 425],
  calcium: [1000, 1000],
  iron: [19, 29],
  magnesium: [440, 370],
  phosphorus: [1000, 1000],
  potassium: [3510, 3510],
  zinc: [17, 13.2],
  copper: [2, 1.7],
  manganese: [4, 4],
  selenium: [40, 40],
  // WHO; ICMR-NIN 2020 sets 140-150 µg for adults.
  iodine: [150, 150],
};

/**
 * Tolerable upper intake levels (ICMR-NIN 2020, US IOM where ICMR sets none)
 * for the nutrients food alone can push too high. Vitamin A's applies to
 * retinol only, which plan foods (no liver) don't come near, so it isn't set.
 */
const UPPER_LIMIT: Partial<Record<PlanNutrientKey, number>> = {
  vitD: 100,
  // The US IOM limit (EFSA sets none: food amounts aren't known to harm).
  manganese: 11,
  iodine: 1100,
  calcium: 2500,
  iron: 45,
  zinc: 40,
  selenium: 400,
  copper: 10,
  phosphorus: 4000,
};

/** Milligrams of sodium a day at most: WHO, and ICMR-NIN's 5 g of salt. */
export const SODIUM_MAX_MG = 2000;
/** Milligrams of sodium in a gram of salt. */
export const SODIUM_PER_SALT_GRAM = 393;
/**
 * Grams of salt to cook a day's meals with, at the least (dal, sabzi, roti
 * dough): the foods' own sodium must leave room for it under the limit.
 */
export const MIN_COOKING_SALT_G = 1;
/** The most sodium a day's foods may bring before cooking salt. */
export const FOOD_SODIUM_MAX_MG = SODIUM_MAX_MG - MIN_COOKING_SALT_G * SODIUM_PER_SALT_GRAM;

/** Grams of salt (to 0.5 g) the day's cooking can use and keep sodium under its limit. */
export function saltAllowance(foodSodiumMg: number): number {
  return Math.max(0, Math.floor(((SODIUM_MAX_MG - foodSodiumMg) / SODIUM_PER_SALT_GRAM) * 2) / 2);
}

/** Milligrams of caffeine a day at most (ICMR-NIN Dietary Guidelines for Indians, 2024). */
export const CAFFEINE_MAX_MG = 300;
/** Grams of EPA + DHA a day to aim for (WHO/FAO 2010): fish, or an algae-oil supplement. */
export const EPA_DHA_MIN_G = 0.25;

/**
 * Grams a day of the established prebiotics (inulin, FOS and GOS) to aim for:
 * about the daily amount trials show feeds bifidobacteria (ISAPP consensus,
 * 2017, cites 3-5 g). Resistant starch and beta-glucan are counted on their own.
 */
export const PREBIOTIC_MIN_G = 5;

/** µg of iodine per g of iodized salt in India: the FSSAI minimum at the shop and in the home (15 ppm). */
export const IODINE_PER_SALT_GRAM = 15;

/**
 * Litres of water a day from food and drink together (EFSA 2010 adequate
 * intakes; ICMR-NIN sets none for adults). More in heat or with exercise.
 */
export function waterTarget(sex?: "male" | "female"): number {
  return sex === "female" ? 2.0 : 2.5;
}

/** WHO/FAO/UNU (2007) adult needs, mg per kg body weight per day; adopted by ICMR-NIN 2020. */
const AMINO_MG_PER_KG = {
  histidine: 10,
  isoleucine: 20,
  leucine: 39,
  lysine: 30,
  /** Methionine + cystine. */
  sulfur: 15,
  /** Phenylalanine + tyrosine. */
  aromatic: 25,
  threonine: 15,
  tryptophan: 4,
  valine: 26,
} as const;

/** Reference weights for the amino acid needs when the user's weight is unknown (ICMR-NIN 2020). */
const REFERENCE_WEIGHT_KG = { male: 65, female: 55 } as const;

export function dailyNutrientTargets(person: TargetPerson): NutrientTargets {
  const pick = ([male, female]: [number, number]) =>
    person.sex === "male" ? male : person.sex === "female" ? female : Math.max(male, female);
  const targets: NutrientTargets = {};
  for (const [key, values] of Object.entries(RDA) as [PlanNutrientKey, [number, number]][]) {
    targets[key] = { min: pick(values) };
  }
  for (const [key, max] of Object.entries(UPPER_LIMIT) as [PlanNutrientKey, number][]) {
    targets[key] = { ...targets[key], max };
  }
  // Perimenopause & menopause bone and post-menstrual adjustments (ICMR-NIN 2020, ISS-031).
  if (person.sex === "female" && person.menopauseStage === "perimenopause") {
    targets.calcium = { ...targets.calcium, min: 1100 };
    targets.vitD = { ...targets.vitD, min: 20 };
  } else if (person.sex === "female" && person.menopauseStage === "menopause") {
    targets.calcium = { ...targets.calcium, min: 1200 };
    targets.vitD = { ...targets.vitD, min: 20 };
    targets.iron = { ...targets.iron, min: 19 };
  }

  const weight = person.weightKg ?? (person.sex === "female" ? REFERENCE_WEIGHT_KG.female : REFERENCE_WEIGHT_KG.male);
  const grams = (mgPerKg: number) => Math.round((mgPerKg * weight) / 10) / 100;
  for (const key of ["histidine", "isoleucine", "leucine", "lysine", "threonine", "tryptophan", "valine"] as const) {
    targets[key] = { min: grams(AMINO_MG_PER_KG[key]) };
  }

  // Fat quality as shares of the day's energy (ICMR-NIN 2020, WHO/FAO 2010).
  const gramsOfEnergy = (share: number) => Math.round(((person.kcal * share) / 9) * 10) / 10;
  targets.sfa = { max: gramsOfEnergy(0.1) };
  targets.trans = { max: gramsOfEnergy(0.01) };
  targets.omega6 = { min: gramsOfEnergy(0.025), max: gramsOfEnergy(0.09) };
  targets.ala = { min: gramsOfEnergy(0.005) };
  targets.cholesterol = { max: 300 };

  // Added sugar under 5% of energy (ICMR-NIN 2024), sodium and caffeine under their daily limits.
  targets.addedSugar = { max: Math.round(((person.kcal * 0.05) / 4) * 10) / 10 };
  targets.sodium = { max: SODIUM_MAX_MG };
  targets.caffeine = { max: CAFFEINE_MAX_MG };
  return targets;
}

/** Combined needs that the per-acid targets above don't express: sulfur and aromatic amino acids. */
export function pairedAminoTargets(person: TargetPerson): { sulfur: number; aromatic: number } {
  const weight = person.weightKg ?? (person.sex === "female" ? REFERENCE_WEIGHT_KG.female : REFERENCE_WEIGHT_KG.male);
  return {
    sulfur: Math.round(AMINO_MG_PER_KG.sulfur * weight) / 1000,
    aromatic: Math.round(AMINO_MG_PER_KG.aromatic * weight) / 1000,
  };
}

// --- Protein quality ---------------------------------------------------------------

/** WHO/FAO/UNU (2007) adult scoring pattern: mg of each essential amino acid per g of protein. */
const SCORING_PATTERN = {
  histidine: 15,
  isoleucine: 30,
  leucine: 59,
  lysine: 45,
  sulfur: 22,
  aromatic: 38,
  threonine: 23,
  tryptophan: 6,
  valine: 39,
} as const;

export type AminoAcidScore = {
  /** The lowest ratio to the scoring pattern, capped at 1 (1 = complete protein). Not digestibility corrected. */
  score: number;
  /** The amino acid with that ratio. */
  limiting: keyof typeof SCORING_PATTERN;
};

/** How complete a set of foods' protein is: its amino acid score against the WHO adult pattern. */
export function aminoAcidScore(n: PlanNutrients, proteinGrams: number): AminoAcidScore | null {
  if (proteinGrams <= 0) return null;
  const mgPerGram = (grams: number) => (grams * 1000) / proteinGrams;
  const amounts: Record<keyof typeof SCORING_PATTERN, number> = {
    histidine: n.histidine,
    isoleucine: n.isoleucine,
    leucine: n.leucine,
    lysine: n.lysine,
    sulfur: n.methionine + n.cystine,
    aromatic: n.phenylalanine + n.tyrosine,
    threonine: n.threonine,
    tryptophan: n.tryptophan,
    valine: n.valine,
  };
  let best: AminoAcidScore | null = null;
  for (const key of Object.keys(SCORING_PATTERN) as (keyof typeof SCORING_PATTERN)[]) {
    const ratio = mgPerGram(amounts[key]) / SCORING_PATTERN[key];
    if (!best || ratio < best.score) best = { score: ratio, limiting: key };
  }
  return best && { score: Math.round(Math.min(1, best.score) * 100) / 100, limiting: best.limiting };
}

/** Nutrients whose day total falls outside its target range. */
export function nutrientGaps(
  n: PlanNutrients,
  targets: NutrientTargets
): { key: PlanNutrientKey; amount: number; min?: number; max?: number }[] {
  const gaps: { key: PlanNutrientKey; amount: number; min?: number; max?: number }[] = [];
  for (const key of PLAN_NUTRIENT_KEYS) {
    const t = targets[key];
    if (!t) continue;
    if ((t.min !== undefined && n[key] < t.min) || (t.max !== undefined && n[key] > t.max)) {
      gaps.push({ key, amount: n[key], ...t });
    }
  }
  return gaps;
}

// --- Logging ---------------------------------------------------------------------

/** Grams per unit, to convert to `FdcRawNutrients` (which stores everything in grams). */
const GRAMS_PER_UNIT = { g: 1, mg: 1e-3, "µg": 1e-6 } as const;

/**
 * `FdcRawNutrients` field for each tracked nutrient. Added sugar has none, and
 * sodium is left out: a logged meal was cooked with salt, so its sodium comes
 * from the food's as-cooked profile, not the plan's salt-free figure.
 */
const FDC_FIELD: Record<Exclude<PlanNutrientKey, "addedSugar" | "sodium" | "inulin" | "gos">, keyof FdcRawNutrients> = {
  sugar: "sugarsTotal",
  sucrose: "sucrose",
  glucose: "glucose",
  fructose: "fructose",
  lactose: "lactose",
  maltose: "maltose",
  galactose: "galactose",
  solubleFiber: "fiberSoluble",
  insolubleFiber: "fiberInsoluble",
  resistantStarch: "resistantStarch",
  betaGlucan: "betaGlucan",
  iodine: "iodineI",
  starch: "starch",
  caffeine: "caffeine",
  water: "water",
  sfa: "fattyAcidsTotalSaturated",
  mufa: "fattyAcidsTotalMonounsaturated",
  pufa: "fattyAcidsTotalPolyunsaturated",
  omega6: "pufa182",
  ala: "pufa183",
  epa: "pufa205N3Epa",
  dha: "pufa226N3Dha",
  trans: "fattyAcidsTotalTrans",
  cholesterol: "cholesterol",
  histidine: "histidine",
  isoleucine: "isoleucine",
  leucine: "leucine",
  lysine: "lysine",
  methionine: "methionine",
  cystine: "cystine",
  phenylalanine: "phenylalanine",
  tyrosine: "tyrosine",
  threonine: "threonine",
  tryptophan: "tryptophan",
  valine: "valine",
  vitA: "vitaminARae",
  vitD: "vitaminDD2D3",
  vitE: "vitaminEAlphaTocopherol",
  vitK: "vitaminKPhylloquinone",
  vitC: "vitaminCTotalAscorbicAcid",
  thiamin: "thiamin",
  riboflavin: "riboflavin",
  niacin: "niacin",
  pantothenic: "pantothenicAcid",
  b6: "vitaminB6",
  folate: "folateDfe",
  b12: "vitaminB12",
  choline: "cholineTotal",
  calcium: "calciumCa",
  iron: "ironFe",
  magnesium: "magnesiumMg",
  phosphorus: "phosphorusP",
  potassium: "potassiumK",
  zinc: "zincZn",
  copper: "copperCu",
  manganese: "manganeseMn",
  selenium: "seleniumSe",
};

/** IU of vitamin D per µg. */
const VITAMIN_D_IU_PER_UG = 40;

/**
 * A plan food's nutrients per 100 g as `FdcRawNutrients` (grams), for a food
 * whose macros may differ from the plan food's (a loosely matched name):
 * amino acids follow protein, fatty acids follow fat, the rest follows the
 * grams of protein + carbs + fat (within 0.5-2x).
 */
export function toFdcRawNutrients(
  per100g: PlanNutrients,
  planMacros: MacroNutrients,
  macros: MacroNutrients = planMacros
): Partial<FdcRawNutrients> {
  const ratio = (mine: number, theirs: number) => (theirs > 0.05 ? mine / theirs : 1);
  const protein = ratio(macros.protein, planMacros.protein);
  const fat = ratio(macros.fat, planMacros.fat);
  const mass = Math.min(2, Math.max(0.5, ratio(macros.protein + macros.carbs + macros.fat, planMacros.protein + planMacros.carbs + planMacros.fat)));
  const out: Partial<FdcRawNutrients> = {};
  const carbs = ratio(macros.carbs, planMacros.carbs);
  for (const key of PLAN_NUTRIENT_KEYS) {
    if (key === "addedSugar" || key === "sodium" || key === "inulin" || key === "gos") continue;
    const info = PLAN_NUTRIENTS[key];
    const scale =
      info.group === "aminoAcids"
        ? protein
        : info.group === "fats"
          ? fat
          : info.group === "carbs" || info.group === "fiber"
            ? carbs
            : info.group === "other"
              ? 1
              : mass;
    out[FDC_FIELD[key]] = per100g[key] * scale * GRAMS_PER_UNIT[info.unit];
  }
  out.vitaminDD2D3InternationalUnits = per100g.vitD * mass * VITAMIN_D_IU_PER_UG;
  return out;
}
