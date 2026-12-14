import assessBody from "@/lib/body/assessBody";
import type { ProfileData } from "@/shared/domain";
import { findActivityBoost, projectBody, type Pace, type Projection } from "@/lib/nutrition/bodyProjection";
import buildNutritionInputs from "@/lib/nutrition/buildNutritionInputs";

/**
 * The goal body already picked, planned for a given effort and activity. The
 * goal screen and the plan reveal both go through here, so their times agree.
 */

type Source = Parameters<typeof buildNutritionInputs>[0] &
  Parameters<typeof assessBody>[0] &
  Pick<ProfileData, "goalBodyFat" | "goalExtraMuscle" | "pace">;

type ActivityLevel = ProfileData["activityLevel"];
type Goal = { bodyFat: number; extraMuscle: number };

/** Plans a goal body: the one picked, or one being shown as a choice. */
export function projectFor(data: Source, goal: Goal, activityLevel: ActivityLevel, pace: Pace): Projection {
  return projectBody({
    sex: data.sex,
    height: data.height,
    weight: data.weight,
    body: assessBody(data),
    goalBodyFat: goal.bodyFat,
    goalExtraMuscle: goal.extraMuscle,
    inputs: buildNutritionInputs({ ...data, activityLevel, pace }),
    pace,
  });
}

const pickedGoal = (data: Source): Goal | undefined =>
  data.goalBodyFat === undefined || data.goalExtraMuscle === undefined
    ? undefined
    : { bodyFat: data.goalBodyFat, extraMuscle: data.goalExtraMuscle };

/** The picked goal body, planned again; undefined before one is picked. */
export function projectGoal(
  data: Source,
  overrides: { activityLevel?: ActivityLevel; pace?: Pace } = {},
): Projection | undefined {
  const goal = pickedGoal(data);
  if (!goal) return undefined;
  return projectFor(data, goal, overrides.activityLevel ?? data.activityLevel, overrides.pace ?? data.pace ?? "standard");
}

/**
 * When a calorie floor holds the goal back, the step up in activity that
 * would speed it up, and the new length.
 */
export function findGoalBoost(data: Source, goal = pickedGoal(data), pace = data.pace ?? "standard") {
  if (!goal) return undefined;
  return findActivityBoost(data.activityLevel, (level) => projectFor(data, goal, level, pace));
}

/** The profile fields a plan sets. */
export function planFields(plan: Projection) {
  return {
    goal: plan.goal,
    targetWeight: plan.targetWeight,
    targetBodyFat: plan.plan === "maintain" ? undefined : plan.targetBodyFat,
    weightChangeRate: plan.weeklyRateKg,
    phases: plan.phases.map((p) => ({
      plan: p.plan,
      goal: p.goal,
      targetWeight: p.targetWeight,
      weeklyRateKg: p.weeklyRateKg,
      weeks: p.weeks,
    })),
  } satisfies Partial<ProfileData>;
}
