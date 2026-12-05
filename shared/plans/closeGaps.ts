/**
 * What closes a day's vitamin and mineral gaps once its foods are chosen, in
 * the order Ripe recommends: food first (the meal engine already did its
 * best), then fortified (+F) staples that are easy to buy in India, then a
 * supplement for whatever is still missing.
 */
import { FORTIFIABLE } from "./foodNutrients";
import {
  EPA_DHA_MIN_G,
  PLAN_NUTRIENTS,
  type NutrientTargets,
  type PlanNutrientKey,
  type PlanNutrients,
} from "./nutrients";

export type FortifiedStaple = "oil" | "milk" | "atta" | "rice" | "salt";

/**
 * What a fortified staple adds per 100 g as eaten, at the LOWEST level the
 * FSSAI Food Safety and Standards (Fortification of Foods) Regulations, 2018
 * allow, so a plan never counts on more than the pack must hold:
 *
 * - edible oil: vitamin A 6 µg and vitamin D 0.11 µg per g;
 * - toned, double-toned and skimmed milk: vitamin A 270 µg and vitamin D 5 µg per litre;
 * - atta and rice: iron 14 mg (as NaFeEDTA, the lowest form), folic acid 75 µg
 *   (x1.7 as dietary folate equivalents) and vitamin B12 0.75 µg per kg; rice
 *   is cooked in recipes, about 2.5x its raw weight;
 * - double fortified salt: iron 850 mg per kg. (Its iodine isn't added here:
 *   all salt sold in India is iodized, so `planDayNutrition` already counts it.)
 */
const FORTIFICATION: Record<FortifiedStaple, Partial<Record<PlanNutrientKey, number>>> = {
  oil: { vitA: 600, vitD: 11 },
  milk: { vitA: 27, vitD: 0.5 },
  atta: { iron: 1.4, folate: 12.75, b12: 0.075 },
  rice: { iron: 0.56, folate: 5.1, b12: 0.03 },
  salt: { iron: 85 },
};
const STAPLE_ORDER: FortifiedStaple[] = ["oil", "milk", "atta", "rice", "salt"];

/** Vitamins and minerals a supplement may fill. */
const GAP_KEYS: PlanNutrientKey[] = [
  "vitA", "vitD", "vitE", "vitK", "vitC", "thiamin", "riboflavin", "niacin", "pantothenic", "b6", "folate", "b12", "choline",
  "calcium", "iron", "magnesium", "phosphorus", "potassium", "zinc", "copper", "manganese", "selenium", "iodine",
];

/**
 * Under 10% short isn't worth a pill: day-to-day eating varies more than
 * that, and RDAs are averages over days. Vitamin D, B12 and omega-3 are the
 * exceptions, since a vegetarian diet barely has them on any day.
 */
const SMALL_GAP = 0.1;
const ALWAYS: ReadonlySet<PlanNutrientKey> = new Set(["vitD", "b12"]);

/**
 * Minerals (and vitamin A) are easy to overdo from pills and interact with
 * medicines; a doctor should check before they're taken.
 */
const ASK_DOCTOR: ReadonlySet<PlanNutrientKey> = new Set([
  "vitA", "calcium", "iron", "magnesium", "phosphorus", "potassium", "zinc", "copper", "manganese", "selenium", "iodine",
]);

export type FortifiedStep = {
  staple: FortifiedStaple;
  /** Grams of the staple in the day's foods (salt: the day's cooking salt). */
  grams: number;
  /** What its +F version adds, only for nutrients still short. */
  adds: Partial<Record<PlanNutrientKey, number>>;
};

export type SupplementStep = {
  /** "omega3" is EPA + DHA (fish oil, or algae oil for vegetarians). */
  key: PlanNutrientKey | "omega3";
  /** How much is still missing a day, in `unit`. */
  amount: number;
  unit: "g" | "mg" | "µg";
  askDoctor: boolean;
};

export type GapPlan = {
  fortified: FortifiedStep[];
  supplements: SupplementStep[];
};

/**
 * The fortified staples and supplements that would close the day's gaps.
 * `foods` are the day's plan foods (name and grams), `saltGrams` its cooking
 * salt; fortified staples are only offered where they're sold (`fortified`).
 */
export function closeGaps(
  nutrients: PlanNutrients,
  targets: NutrientTargets,
  foods: readonly { name: string; grams: number }[],
  options: { fortified: boolean; saltGrams?: number }
): GapPlan {
  const have = { ...nutrients };
  const missing = (key: PlanNutrientKey) => {
    const min = targets[key]?.min;
    return min ? Math.max(0, min - have[key]) : 0;
  };

  const fortified: FortifiedStep[] = [];
  if (options.fortified) {
    const grams: Record<FortifiedStaple, number> = { oil: 0, milk: 0, atta: 0, rice: 0, salt: options.saltGrams ?? 0 };
    for (const food of foods) {
      if (!Object.hasOwn(FORTIFIABLE, food.name)) continue;
      const parts = FORTIFIABLE[food.name];
      for (const staple of ["oil", "milk", "atta", "rice"] as const) grams[staple] += ((parts[staple] ?? 0) * food.grams) / 100;
    }
    for (const staple of STAPLE_ORDER) {
      if (grams[staple] < 1) continue;
      const adds: Partial<Record<PlanNutrientKey, number>> = {};
      for (const [key, per100] of Object.entries(FORTIFICATION[staple]) as [PlanNutrientKey, number][]) {
        if (missing(key) <= 0) continue;
        adds[key] = (per100 * grams[staple]) / 100;
      }
      if (Object.keys(adds).length === 0) continue;
      for (const [key, amount] of Object.entries(adds) as [PlanNutrientKey, number][]) have[key] += amount;
      fortified.push({ staple, grams: Math.round(grams[staple]), adds });
    }
  }

  const supplements: SupplementStep[] = [];
  for (const key of GAP_KEYS) {
    const min = targets[key]?.min;
    const gap = missing(key);
    if (!min || gap <= 0 || (!ALWAYS.has(key) && gap / min < SMALL_GAP)) continue;
    supplements.push({ key, amount: gap, unit: PLAN_NUTRIENTS[key].unit, askDoctor: ASK_DOCTOR.has(key) });
  }
  const longChain = have.epa + have.dha;
  if (longChain < EPA_DHA_MIN_G) {
    supplements.push({ key: "omega3", amount: Math.round((EPA_DHA_MIN_G - longChain) * 1000), unit: "mg", askDoctor: false });
  }
  return { fortified, supplements };
}
