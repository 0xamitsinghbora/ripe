import type { CheckInRecalibrateMealInput } from "../../../shared/api";
import { type Profile, type Targets, dayRollover } from "../../../shared/domain";
import { recentIntakeAverages } from "../../../shared/nutrition/recentIntake";
import { type AdaptationWeek } from "../../../shared/plans/adaptation";
import buildNutritionInputs from "../../../shared/nutrition/buildNutritionInputs";
import { computeNutritionTargetsDetail, type NutritionTargetsDetail } from "../../../shared/nutrition/computeNutritionTargets";

export { recentIntakeAverages };

export function getProfileAdaptation(
  profile: Profile,
  meals: readonly CheckInRecalibrateMealInput[] = [],
  now = Date.now(),
): NutritionTargetsDetail | undefined {
  const data = profile.data;
  if (!data) return undefined;
  const recent = recentIntakeAverages(meals, now, dayRollover(data));
  return computeNutritionTargetsDetail(buildNutritionInputs(data, now, recent));
}

type AdaptationStepUpdate = {
  targets: Targets;
  week: AdaptationWeek;
};

/**
 * Returns updated daily targets when the user crosses into a new adaptation
 * week (e.g. Week 1 -> Week 2 -> Week 3 -> Full) even during TDEE cold start
 * or without weigh-ins. Skipped if the user set a custom macro split.
 */
export function getAdaptationStepUpdate(params: {
  profile: Profile;
  meals?: readonly CheckInRecalibrateMealInput[];
  now?: number;
}): AdaptationStepUpdate | undefined {
  const { profile, meals = [], now = Date.now() } = params;
  const { data, targets: oldTargets, macroSplit } = profile;
  if (!data || macroSplit || data.goalReachedAt !== undefined) return undefined;
  const start = data.adaptationStartedAt ?? data.phaseStartedAt;
  if (start === undefined) return undefined;

  const detail = getProfileAdaptation(profile, meals, now);
  if (!detail) return undefined;

  // Never leapfrog protein targets inside Week 1 based on a couple of logged days;
  // step-ups happen cleanly on week boundaries (Week 2 -> Week 3 -> Full).
  if (detail.adaptation.week === 1) return undefined;

  const next = detail.targets;
  if (
    next.protein === oldTargets.protein &&
    next.carbs === oldTargets.carbs &&
    next.fat === oldTargets.fat &&
    next.calories === oldTargets.calories
  ) {
    return undefined;
  }

  if (Math.abs(next.protein - oldTargets.protein) < 1 && Math.abs(next.calories - oldTargets.calories) < 5) {
    return undefined;
  }

  return { targets: next, week: detail.adaptation.week };
}
