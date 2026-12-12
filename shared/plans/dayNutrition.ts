/**
 * A plan day's nutrition beyond macros, worked out from its meals: fibre,
 * gut health, every tracked nutrient against its target, how complete the
 * protein is, the day's cooking salt and water, its tastes and textures, and
 * what would close any vitamin and mineral gap. The app uses this rather than
 * the plan's stored `nutrition`, which goes stale when a meal is swapped and
 * which the vegetarian day doesn't carry.
 */
import type { DietPlanMeal, Flavor, Texture } from "../plans";
import {
  adaptationStateForWeek,
  rampedFiberBand,
  rampedPrebioticMinG,
  type AdaptationWeek,
} from "./adaptation";
import { closeGaps, type GapPlan } from "./closeGaps";
import {
  addNutrients,
  aminoAcidScore,
  dailyNutrientTargets,
  emptyNutrients,
  FIBER_PER_1000_KCAL,
  IODINE_PER_SALT_GRAM,
  LIFESTYLE_FIBER_PER_1000_KCAL,
  nutrientsOf,
  PREBIOTIC_MIN_G,
  saltAllowance,
  waterTarget,
  type AminoAcidScore,
  type NutrientTargets,
  type PlanNutrients,
} from "./nutrients";
import * as DATABASES from "./regionalDatabases";
import type { FoodTemplate } from "./regionalDatabases";

let templatesByName: Map<string, FoodTemplate> | undefined;

/** The plan food with exactly this name (rules-engine plans use these names). */
function templateNamed(name: string): FoodTemplate | undefined {
  if (!templatesByName) {
    templatesByName = new Map();
    for (const [key, list] of Object.entries(DATABASES)) {
      if (key.endsWith("_FOOD_DATABASE")) for (const f of list as FoodTemplate[]) templatesByName.set(f.name, f);
    }
  }
  return templatesByName.get(name);
}

export type DayNutrition = {
  nutrients: PlanNutrients;
  targets: NutrientTargets;
  fiber: number;
  fiberBand: { min: number; max: number };
  /** Daily prebiotic target (inulin + FOS + GOS, g), stepped up over Weeks 1–3. */
  prebioticTarget: number;
  /** Labels of the day's foods with live cultures, and with prebiotic fibre. */
  probiotics: string[];
  prebiotics: string[];
  aminoAcidScore: AminoAcidScore | null;
  /** Grams of salt the day's cooking can use and keep sodium under 2000 mg. */
  saltGrams: number;
  /** Litres: the day's need (food and drink together), what the food holds, and what's left to drink. */
  water: { target: number; fromFood: number; toDrink: number };
  /** Every taste and texture the day's foods bring, most common first. */
  flavors: Flavor[];
  textures: Texture[];
  /** Fortified staples and supplements that would close what the food leaves short. */
  gaps: GapPlan;
  /**
   * Share of the day's calories from foods with measured nutrients (0-1).
   * Model-made plans name foods freely; under about 0.9 the totals are partial.
   */
  coverage: number;
};

export function planDayNutrition(
  meals: readonly DietPlanMeal[],
  person: {
    sex?: "male" | "female";
    weightKg?: number;
    kcal: number;
    /** Whether fortified (+F) staples are sold where the user lives (India). */
    fortified?: boolean;
    /** Ramp week (1–3) when adapting gradually; 4 or omitted = full target. */
    adaptationWeek?: AdaptationWeek;
    /** Whether lifestyle conditions raise the target fibre density to 16 g/1000 kcal. */
    lifestyleConditions?: boolean;
  }
): DayNutrition {
  const nutrients = emptyNutrients();
  const probiotics = new Set<string>();
  const prebiotics = new Set<string>();
  const flavorCount = new Map<Flavor, number>();
  const textureCount = new Map<Texture, number>();
  const measured: { name: string; grams: number }[] = [];
  let fiber = 0;
  let protein = 0;
  let kcal = 0;
  let measuredKcal = 0;
  for (const food of meals.flatMap((m) => m.foods)) {
    const template = templateNamed(food.name);
    const per100 = nutrientsOf(food.name);
    const foodKcal = food.calories ?? food.macros.protein * 4 + food.macros.carbs * 4 + food.macros.fat * 9;
    kcal += foodKcal;
    protein += food.macros.protein;
    fiber += food.fiber ?? (template ? (template.profile.fiber * food.grams) / 100 : 0);
    if (!template || !per100) continue;
    measuredKcal += foodKcal;
    measured.push({ name: food.name, grams: food.grams });
    addNutrients(nutrients, per100, food.grams);
    if (template.profile.gut.includes("probiotic")) probiotics.add(template.label);
    if (template.profile.gut.includes("prebiotic")) prebiotics.add(template.label);
    for (const f of template.profile.flavors) flavorCount.set(f, (flavorCount.get(f) ?? 0) + 1);
    for (const t of template.profile.textures) textureCount.set(t, (textureCount.get(t) ?? 0) + 1);
  }
  const targets = dailyNutrientTargets(person);
  const saltGrams = saltAllowance(nutrients.sodium);
  // Salt sold in India must be iodized (FSSAI): the day's cooking salt brings
  // its iodine. Elsewhere it may not be, so it isn't counted.
  if (person.fortified) nutrients.iodine += saltGrams * IODINE_PER_SALT_GRAM;
  const waterNeed = waterTarget(person.sex);
  const fromFood = Math.round(nutrients.water / 100) / 10;
  const byCount = <T>(m: Map<T, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const state = adaptationStateForWeek(person.adaptationWeek ?? 4);
  const targetFiberPer1000 = person.lifestyleConditions ? LIFESTYLE_FIBER_PER_1000_KCAL : FIBER_PER_1000_KCAL;
  return {
    nutrients,
    targets,
    fiber: Math.round(fiber * 10) / 10,
    fiberBand: rampedFiberBand(person.kcal, targetFiberPer1000, state),
    prebioticTarget: rampedPrebioticMinG(PREBIOTIC_MIN_G, state),
    probiotics: [...probiotics],
    prebiotics: [...prebiotics],
    aminoAcidScore: aminoAcidScore(nutrients, protein),
    saltGrams,
    water: { target: waterNeed, fromFood, toDrink: Math.max(0, Math.round((waterNeed - fromFood) * 10) / 10) },
    flavors: byCount(flavorCount),
    textures: byCount(textureCount),
    gaps: closeGaps(nutrients, targets, measured, { fortified: person.fortified ?? false, saltGrams }),
    coverage: kcal > 0 ? measuredKcal / kcal : 0,
  };
}
