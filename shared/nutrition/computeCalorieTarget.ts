import { maternityOf, type ProfileData } from "../domain";
import { clamp, getAge } from "../math";
import computeBmr from "./computeBmr";

type Params = {
  goal: ProfileData["goal"];
  weightChangeRate: number;
  maintenanceCalories: number;
  sex: ProfileData["sex"];
  bmr: number;
  age: number;
  /** Capped at 0.20 (20%) for lifestyle-managed clinical borderline mode. */
  maxDeficitRatio?: number;
};

export const kcalPerKg = 7700;
const minKcalMale = 1600;
const minKcalFemale = 1200;

/** The lowest daily target the app ever sets, whatever the height or pace. */
export function calorieFloor(sex: ProfileData["sex"]): number {
  return sex === "male" ? minKcalMale : minKcalFemale;
}

/**
 * The least one day may go to when calories move between days. While pregnant
 * or breastfeeding that is the whole target, so no day gives any up. Sex
 * unknown (onboarding not finished): the lower floor.
 */
export function dayFloor(data: Pick<ProfileData, "sex" | "maternity"> | undefined, target: number): number {
  return maternityOf(data) ? target : calorieFloor(data?.sex ?? "female");
}

export const MAX_WEEKLY_LOSS_KG = 1.5;
const TEEN_BMR_MULTIPLIER = 1.15;

export function dynamicBmrFloor(bmr: number, age: number): number {
  return bmr * (age < 18 ? TEEN_BMR_MULTIPLIER : 1);
}

/**
 * Full safety floor for a user's daily calorie target (matching
 * `computeCalorieTargetWithMeta`): maternity holds `target` unchanged,
 * teens < 18 stay at >= 1.15 × BMR, and adults stay at >= max(calorieFloor, BMR).
 */
export function safetyCalorieFloor(
  data: Pick<ProfileData, "sex" | "maternity" | "weight" | "height" | "birthDate">,
  target: number,
  now = Date.now(),
): number {
  if (maternityOf(data)) return target;
  const age = getAge(new Date(data.birthDate), new Date(now));
  const bmr = computeBmr({ sex: data.sex, weight: data.weight, height: data.height, age });
  return Math.max(calorieFloor(data.sex), Math.ceil(dynamicBmrFloor(bmr, age)));
}

export function computeCalorieTargetWithMeta({
  goal,
  weightChangeRate,
  maintenanceCalories,
  sex,
  bmr,
  age,
  maxDeficitRatio = 0.3,
}: Params): { calories: number; hitCalorieFloor: boolean } {
  const safeRate = clamp(weightChangeRate, 0, MAX_WEEKLY_LOSS_KG);
  const rateKgPerWeek = goal === "maintain" ? 0 : safeRate;
  const dailyDelta = rateKgPerWeek * (kcalPerKg / 7);

  const maxDeficit = maintenanceCalories * clamp(maxDeficitRatio, 0.05, 0.3);
  const maxSurplus = maintenanceCalories * 0.2;

  // Healthy seniors (60+): cap daily deficit at <= 300 kcal/day to preserve muscle mass.
  const capKcal = age >= 60 ? Math.min(maxDeficit, 300) : maxDeficit;

  let appliedDelta = 0;
  if (goal === "lose") {
    appliedDelta = clamp(dailyDelta, 0, capKcal);
  } else if (goal === "gain") {
    appliedDelta = clamp(dailyDelta, 0, maxSurplus);
  }

  let rawTargetCalories = maintenanceCalories;
  if (goal === "lose") {
    rawTargetCalories = maintenanceCalories - appliedDelta;
  } else if (goal === "gain") {
    rawTargetCalories = maintenanceCalories + appliedDelta;
  }

  const minAbsolute = calorieFloor(sex);
  // Adults never go under resting needs; people still growing stay above them.
  const minDynamic = dynamicBmrFloor(bmr, age);
  const floor = Math.max(minAbsolute, minDynamic);
  const targetCalories = Math.max(floor, rawTargetCalories);
  const hitCalorieFloor = goal === "lose" && rawTargetCalories < floor && maintenanceCalories > floor;

  // A floor may shrink a deficit, but never turn it into a surplus -- except
  // the absolute floor, which holds even for a very small body.
  const calories =
    goal === "lose" ? Math.max(minAbsolute, Math.min(targetCalories, maintenanceCalories)) : targetCalories;
  return { calories, hitCalorieFloor };
}

export default function computeCalorieTarget(params: Params) {
  return computeCalorieTargetWithMeta(params).calories;
}
