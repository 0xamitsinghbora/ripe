import type { CheckInRecalibrateMealInput } from "../../../shared/api";
import { type Profile, type Targets, dayRollover } from "../../../shared/domain";
import { DAY_MS, dayOf, round1 } from "../../../shared/math";
import { type AdaptationWeek } from "../../../shared/plans/adaptation";
import buildNutritionInputs from "../../../shared/nutrition/buildNutritionInputs";
import { computeNutritionTargetsDetail, type NutritionTargetsDetail } from "../../../shared/nutrition/computeNutritionTargets";

const RECENT_WINDOW_DAYS = 14;
const MIN_COMPLETE_DAY_KCAL = 800;
const MIN_COMPLETE_DAYS = 2;

type RecentIntakeAverages = {
  proteinG?: number;
  fiberPer1000Kcal?: number;
};

/**
 * Average daily protein (g) and fibre density (g / 1,000 kcal) across recent
 * complete logged days (excluding today so partial logs don't skew downward).
 * Requires at least 2 complete days (>= 800 kcal) to serve as a baseline.
 */
export function recentIntakeAverages(
  meals: readonly CheckInRecalibrateMealInput[],
  now = Date.now(),
  rolloverMinutes = 0,
): RecentIntakeAverages {
  const today = dayOf(now, rolloverMinutes);
  const cutoff = today - RECENT_WINDOW_DAYS * DAY_MS;
  const byDay = new Map<number, { kcal: number; protein: number; fiber: number }>();

  for (const meal of meals) {
    if (meal.status !== "done" || !meal.totalMacros) continue;
    const day = dayOf(meal.createdAt, rolloverMinutes);
    if (day >= today || day < cutoff) continue;
    const prev = byDay.get(day) ?? { kcal: 0, protein: 0, fiber: 0 };
    byDay.set(day, {
      kcal: prev.kcal + (meal.totalMacros.calories || 0),
      protein: prev.protein + (meal.totalMacros.protein || 0),
      fiber: prev.fiber + (meal.totalMicros?.fiber ?? 0),
    });
  }

  const completeDays = [...byDay.values()].filter((d) => d.kcal >= MIN_COMPLETE_DAY_KCAL);
  if (completeDays.length < MIN_COMPLETE_DAYS) return {};

  const count = completeDays.length;
  const avgProtein = completeDays.reduce((sum, d) => sum + d.protein, 0) / count;
  const avgFiberPer1000 =
    completeDays.reduce((sum, d) => sum + (d.fiber * 1000) / Math.max(1, d.kcal), 0) / count;
  return {
    proteinG: Math.round(avgProtein),
    fiberPer1000Kcal: round1(avgFiberPer1000),
  };
}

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
