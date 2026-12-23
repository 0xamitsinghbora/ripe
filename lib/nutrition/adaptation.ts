import { type Meal, type Profile, dayRollover } from "@/shared/domain";
import { recentIntakeAverages } from "@/shared/nutrition/recentIntake";
import { adaptationState, type AdaptationWeek } from "@/shared/plans/adaptation";
import buildNutritionInputs from "@/shared/nutrition/buildNutritionInputs";
import { computeNutritionTargetsDetail, type NutritionTargetsDetail } from "@/shared/nutrition/computeNutritionTargets";

export { recentIntakeAverages };

/**
 * Current adaptation week (1–3 ramp, 4 = full) for a profile, accounting for
 * how long the plan has been running.
 */
export function currentAdaptationWeek(profile: Profile, now = Date.now()): AdaptationWeek {
  const data = profile.data;
  if (!data) return 4;
  const start = data.adaptationStartedAt ?? data.phaseStartedAt;
  return adaptationState(start, now).week;
}

/**
 * Full nutrition target breakdown for the user's profile at `now`, including
 * active ramped targets, post-ramp full targets, and ramped fibre/prebiotic bands.
 */
export function getProfileAdaptation(
  profile: Profile,
  meals: readonly Meal[] = [],
  now = Date.now(),
): NutritionTargetsDetail | undefined {
  const data = profile.data;
  if (!data) return undefined;
  const recent = recentIntakeAverages(meals, now, dayRollover(data));
  return computeNutritionTargetsDetail(buildNutritionInputs(data, now, recent));
}
