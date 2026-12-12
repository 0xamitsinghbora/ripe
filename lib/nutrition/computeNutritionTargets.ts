import type { DailyMovement, NutritionProfileData, Targets } from "@/lib/db/types";
import getAge from "../utils/getAge";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import {
  adaptationState,
  rampedFiberBand,
  rampedPrebioticMinG,
  type AdaptationState,
} from "@/shared/plans/adaptation";
import {
  FIBER_PER_1000_KCAL,
  LIFESTYLE_FIBER_PER_1000_KCAL,
  PREBIOTIC_MIN_G,
} from "@/shared/plans/nutrients";
import computeBmr from "./computeBmr";
import computeCalorieTarget, { calorieFloor } from "./computeCalorieTarget";
import computeExerciseCalories from "./computeExerciseCalories";
import computeMacroTargets from "./computeMacroTargets";
import computeMaintenanceCalories from "./computeMaintenanceCalories";
import { computeProteinTargetDetail } from "./computeProteinTarget";
import getNeatMultiplier from "./getNeatMultiplier";

/** The profile fields required to compute nutrition targets. */
export type NutritionInputs = Pick<
  NutritionProfileData,
  | "sex"
  | "birthDate"
  | "height"
  | "weight"
  | "activityLevel"
  | "weeklyWorkouts"
  | "training"
  | "goal"
  | "liftingExperience"
  | "cardioExperience"
  | "weightChangeRate"
> & {
  /** The job or daily routine; raises everyday movement above the activity level's. */
  dailyMovement?: DailyMovement;
  /** Percent, from `assessBody`. */
  bodyFat: number;
  /** Measured burn over the formula's; 1 when unknown. */
  energyFactor?: number;
  /** Adds the calories a baby needs and raises the protein floor. */
  motherhood?: "pregnant" | "breastfeeding";
  /** Perimenopause or menopause: preserves lean mass with a 1.2 g/kg protein floor (ISS-031). */
  menopauseStage?: "perimenopause" | "menopause";
  /** Caps protein. */
  kidneyDisease?: boolean;
  /** The plan builds muscle, so protein is set for strength training. */
  buildsMuscle?: boolean;
  /** Clinical borderline mode caps calorie deficit at <= 20% (ISS-091). */
  lifestyleManaged?: boolean;
  /** Epoch ms when the gradual protein/fibre adaptation ramp started. */
  adaptationStartedAt?: number;
  /** Clock reference for adaptation progress. */
  adaptationNow?: number;
  /** Minimum starting protein floor (g/day) when re-anchoring a ramp after a goal change. */
  adaptationBaselineProteinG?: number;
  /** Recent average daily protein (g) from logged meals. */
  recentAvgProteinG?: number;
  /** Recent average daily fibre density (g per 1,000 kcal) from logged meals. */
  recentFiberPer1000Kcal?: number;
};

/**
 * Extra kcal a day on top of the mother's own needs (ICMR-NIN 2020 RDA):
 * +350 in the 2nd and 3rd trimesters, +600 while breastfeeding in the first
 * six months (+520 after). The trimester and the baby's age aren't asked, so
 * each gets its main figure.
 */
export const MOTHERHOOD_KCAL = { pregnant: 350, breastfeeding: 600 } as const;

/** Maintenance and target calories; the body projection uses these too. */
export function computeEnergy(data: NutritionInputs) {
  const age = getAge(new Date(data.birthDate));
  const bmr = computeBmr({ age, ...data });
  const formula = computeMaintenanceCalories({
    bmr,
    neatMultiplier: getNeatMultiplier(data),
    exerciseCalories: computeExerciseCalories(data),
  });
  const extra = data.motherhood ? MOTHERHOOD_KCAL[data.motherhood] : 0;
  const maintenance = formula * (data.energyFactor ?? 1) + extra;
  const target = computeCalorieTarget({
    ...data,
    age,
    bmr,
    maintenanceCalories: maintenance,
    ...(data.lifestyleManaged ? { maxDeficitRatio: 0.2 } : {}),
  });
  return { maintenance, target };
}

export type NutritionTargetsDetail = {
  /** Active daily targets (ramped during Weeks 1–3 when `adaptationStartedAt` is set). */
  targets: Targets;
  /** Full post-adaptation targets (Week 4+). */
  fullTargets: Targets;
  adaptation: AdaptationState;
  proteinRamping: boolean;
  fiberBand: { min: number; max: number };
  fullFiberBand: { min: number; max: number };
  prebioticTarget: number;
};

function finalizeTargets(data: NutritionInputs, calorieTarget: number, age: number, stripAdaptation: boolean): Targets {
  const macroTargets = computeMacroTargets({
    ...data,
    ...(stripAdaptation
      ? { adaptationStartedAt: undefined, adaptationNow: undefined, adaptationBaselineProteinG: undefined, recentAvgProteinG: undefined }
      : {}),
    age,
    pregnant: data.motherhood !== undefined,
    calorieTarget,
  });

  // Rounding grams can land a few kcal under the floor: top up with carbs (ISS-029).
  const short = calorieFloor(data.sex) - macrosToKcal(macroTargets);
  const macros = short > 0 ? { ...macroTargets, carbs: macroTargets.carbs + Math.ceil(short / 4) } : macroTargets;
  return {
    calories: macrosToKcal(macros),
    ...macros,
  };
}

/**
 * Computes both active (adapted) targets and full post-ramp targets, plus
 * ramped fibre/prebiotic ranges.
 */
export function computeNutritionTargetsDetail(data: NutritionInputs): NutritionTargetsDetail {
  const age = getAge(new Date(data.birthDate));
  const { target: calorieTarget } = computeEnergy(data);
  const targets = finalizeTargets(data, calorieTarget, age, false);
  const fullTargets = data.adaptationStartedAt !== undefined
    ? finalizeTargets(data, calorieTarget, age, true)
    : targets;
  const adaptation = adaptationState(data.adaptationStartedAt, data.adaptationNow);
  const proteinDetail = computeProteinTargetDetail({
    ...data,
    age,
    pregnant: data.motherhood !== undefined,
  });
  const baseFiberPer1000 = data.lifestyleManaged ? LIFESTYLE_FIBER_PER_1000_KCAL : FIBER_PER_1000_KCAL;
  const fiberBand = rampedFiberBand(targets.calories, baseFiberPer1000, adaptation, data.recentFiberPer1000Kcal);
  const fullFiberBand = rampedFiberBand(
    fullTargets.calories,
    baseFiberPer1000,
    adaptationState(undefined),
  );
  const prebioticTarget = rampedPrebioticMinG(PREBIOTIC_MIN_G, adaptation);
  return {
    targets,
    fullTargets,
    adaptation,
    proteinRamping: proteinDetail.isRamping && targets.protein < fullTargets.protein,
    fiberBand,
    fullFiberBand,
    prebioticTarget,
  };
}

/**
 * Computes daily nutrition targets from a completed profile. Client-side port
 * of the former convex/nutrition/computeNutritionTargets query.
 */
export default function computeNutritionTargets(data: NutritionInputs): Targets {
  return computeNutritionTargetsDetail(data).targets;
}
