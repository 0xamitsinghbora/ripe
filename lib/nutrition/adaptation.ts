import { type Meal, type Profile, dayRollover } from "@/shared/domain";
import { dayOf } from "@/lib/progress/streaks";
import { DAY_MS, round1 } from "@/shared/math";
import { adaptationState, type AdaptationWeek } from "@/shared/plans/adaptation";
import buildNutritionInputs from "@/shared/nutrition/buildNutritionInputs";
import { computeNutritionTargetsDetail, type NutritionTargetsDetail } from "@/shared/nutrition/computeNutritionTargets";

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
  meals: readonly Meal[],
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
