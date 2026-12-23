import buildNutritionInputs from "@/shared/nutrition/buildNutritionInputs";
import { kcalPerKg, MAX_WEEKLY_LOSS_KG } from "@/shared/nutrition/computeCalorieTarget";
import { computeEnergy } from "@/shared/nutrition/computeNutritionTargets";
import { maternityOf, type ProfileData } from "@/shared/domain";
import { getAge } from "@/shared/math";

const ADULT_AGE = 18;
/** Faster than any plan goes, so the safety limits decide. */
const FASTEST_KG = MAX_WEEKLY_LOSS_KG;

export type CalorieRange = {
  /** The least a day can be set to. */
  min: number;
  max: number;
  /** What this body uses a day. */
  maintenance: number;
};

/**
 * How far the daily calories can be moved by hand: from the biggest cut the
 * plan itself may make (resting needs, the floor, the smaller cut for older
 * people and for a health condition) to its biggest surplus. Nobody under 18,
 * pregnant or breastfeeding can be set below what they use.
 */
export function calorieRange(data: ProfileData, now = Date.now()): CalorieRange {
  const inputs = buildNutritionInputs(data, now);
  const { maintenance, target: cut } = computeEnergy({ ...inputs, goal: "lose", weightChangeRate: FASTEST_KG });
  const { target: surplus } = computeEnergy({ ...inputs, goal: "gain", weightChangeRate: FASTEST_KG });
  const neverCuts = getAge(new Date(data.birthDate), new Date(now)) < ADULT_AGE || maternityOf(data) !== undefined;
  const tens = (kcal: number) => Math.ceil(Math.round(kcal) / 10) * 10;
  return { min: tens(neverCuts ? Math.max(cut, maintenance) : cut), max: tens(surplus), maintenance: tens(maintenance) };
}

/** kg a week these calories move the weight by; negative is loss. */
export function weeklyChangeKg(calories: number, maintenance: number): number {
  return ((calories - maintenance) * 7) / kcalPerKg;
}
