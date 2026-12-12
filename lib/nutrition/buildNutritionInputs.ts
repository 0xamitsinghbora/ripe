import assessBody from "@/lib/body/assessBody";
import { hasLifestyleConditions, isProtected, motherhoodOf } from "@/lib/body/safety";
import type { ProfileData } from "@/lib/db/types";
import type { Pace } from "./bodyProjection";
import type { NutritionInputs } from "./computeNutritionTargets";

type Source = Pick<
  ProfileData,
  | "sex"
  | "birthDate"
  | "height"
  | "weight"
  | "activityLevel"
  | "dailyMovement"
  | "goal"
  | "weightChangeRate"
  | "resistanceTrainingExperience"
  | "neck"
  | "waist"
  | "hip"
  | "look"
  | "tapeWeight"
  | "trouser"
  | "country"
  | "safety"
  | "energyFactor"
  | "phases"
  | "pace"
  | "menopauseStage"
  | "lifestyleConditions"
  | "weeklyWorkouts"
  | "dietStepsOnly"
> & {
  phaseStartedAt?: number;
  adaptationStartedAt?: number;
  adaptationBaselineProteinG?: number;
};

/**
 * Workouts already part of each activity answer. The profile's own
 * `weeklyWorkouts` is a plan for the future, so it doesn't count as burned.
 */
const WORKOUTS = {
  sedentary: "0-2",
  lightly_active: "0-2",
  moderately_active: "3-5",
  very_active: "6+",
} as const;

type Workouts = NutritionInputs["weeklyWorkouts"];
const WORKOUT_RANK: Workouts[] = ["0-2", "3-5", "6+"];

/**
 * Training each effort signs up for: "Steady" and "All in" promise workouts,
 * so their burn counts. Without it a sedentary cut sits at the calorie floor
 * for every effort and all three land on the same date.
 */
export const PACE_WORKOUTS: Record<Pace, Workouts> = {
  slow: "0-2",
  standard: "3-5",
  fast: "6+",
};

/** The activity answer's workouts, or the effort's if that asks for more. */
function getWorkouts(data: Pick<ProfileData, "activityLevel" | "pace">): Workouts {
  const fromActivity = WORKOUTS[data.activityLevel];
  const fromPace = data.pace ? PACE_WORKOUTS[data.pace] : "0-2";
  return WORKOUT_RANK.indexOf(fromPace) > WORKOUT_RANK.indexOf(fromActivity) ? fromPace : fromActivity;
}

/**
 * How often the workout plan should train: the exercise answer, raised by the
 * effort at most one step. "All in" from "Not at all" is three to five days,
 * not a six-day split, and someone already training six days keeps them
 * whatever the effort (ISS-030).
 */
export function plannedWorkouts(data: Pick<ProfileData, "activityLevel" | "pace">): Workouts {
  const fromActivity = WORKOUT_RANK.indexOf(WORKOUTS[data.activityLevel]);
  const fromPace = WORKOUT_RANK.indexOf(PACE_WORKOUTS[data.pace ?? "standard"]);
  const rank = Math.max(fromActivity, Math.min(fromPace, fromActivity + 1));
  return WORKOUT_RANK[Math.min(rank, WORKOUT_RANK.length - 1)];
}

/**
 * A measured burn holds only for the activity it was measured at: a new job
 * or exercise level starts from the formula again.
 */
export function isSameActivity(
  factor: NonNullable<ProfileData["energyFactor"]>,
  data: Pick<ProfileData, "activityLevel" | "dailyMovement">,
): boolean {
  return factor.activityLevel === data.activityLevel && factor.dailyMovement === data.dailyMovement;
}

/** The one place a profile becomes inputs for the nutrition engine. */
export default function buildNutritionInputs(
  data: Source,
  now?: number,
  recent?: { proteinG?: number; fiberPer1000Kcal?: number },
): NutritionInputs {
  const steady = isProtected(data);
  const noLifting = data.dietStepsOnly === true || data.weeklyWorkouts === "0";
  // Someone held steady isn't on a plan, so the effort's workouts don't apply.
  const weeklyWorkouts = noLifting ? "0-2" : steady ? WORKOUTS[data.activityLevel] : getWorkouts(data);
  // Any step ahead that builds muscle: the cut before it is lifted through too.
  const buildsMuscle = !steady && !noLifting && (data.phases ?? []).some((p) => p.plan !== "lose");
  const adaptationStartedAt =
    !steady && now !== undefined ? (data.adaptationStartedAt ?? data.phaseStartedAt) : undefined;
  return {
    sex: data.sex,
    birthDate: data.birthDate,
    height: data.height,
    weight: data.weight,
    activityLevel: data.activityLevel,
    dailyMovement: data.dailyMovement,
    weeklyWorkouts,
    // Building muscle means strength workouts, even on "Relaxed" from "Not at all" (ISS-008).
    training:
      noLifting || (!buildsMuscle && data.activityLevel === "sedentary" && weeklyWorkouts === "0-2")
        ? "none"
        : "both",
    goal: steady ? "maintain" : data.goal,
    liftingExperience: data.resistanceTrainingExperience ?? "beginner",
    cardioExperience: "beginner",
    weightChangeRate: data.weightChangeRate,
    bodyFat: assessBody(data).bodyFat,
    energyFactor:
      !steady && data.energyFactor && isSameActivity(data.energyFactor, data)
        ? data.energyFactor.value : 1,
    motherhood: motherhoodOf(data),
    menopauseStage: data.sex === "female" ? data.menopauseStage : undefined,
    kidneyDisease: data.safety?.includes("kidney_disease") ?? false,
    buildsMuscle,
    ...(hasLifestyleConditions(data) ? { lifestyleManaged: true } : {}),
    ...(adaptationStartedAt !== undefined
      ? {
          adaptationStartedAt,
          adaptationNow: now,
          ...(data.adaptationBaselineProteinG !== undefined
            ? { adaptationBaselineProteinG: data.adaptationBaselineProteinG }
            : {}),
          ...(recent?.proteinG !== undefined ? { recentAvgProteinG: recent.proteinG } : {}),
          ...(recent?.fiberPer1000Kcal !== undefined ? { recentFiberPer1000Kcal: recent.fiberPer1000Kcal } : {}),
        }
      : {}),
  };
}
