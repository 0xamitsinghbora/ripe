import { isProtected } from "@/lib/body/safety";
import type { Meal, Profile, Targets } from "@/lib/db/types";
import { dayOf } from "@/lib/progress/streaks";
import { adaptationState, type AdaptationWeek } from "@/shared/plans/adaptation";
import buildNutritionInputs from "./buildNutritionInputs";
import { computeNutritionTargetsDetail, type NutritionTargetsDetail } from "./computeNutritionTargets";

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_WINDOW_DAYS = 14;
const MIN_COMPLETE_DAY_KCAL = 800;
const MIN_COMPLETE_DAYS = 2;

export type RecentIntakeAverages = {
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
    fiberPer1000Kcal: Math.round(avgFiberPer1000 * 10) / 10,
  };
}

/**
 * Current adaptation week (1–3 ramp, 4 = full) for a profile, accounting for
 * how long the plan has been running.
 */
export function currentAdaptationWeek(profile: Profile, now = Date.now()): AdaptationWeek {
  const data = profile.data;
  if (!data || isProtected(data)) return 4;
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
  if (!data || isProtected(data)) return undefined;
  const recent = recentIntakeAverages(meals, now, data.dayRolloverMinutes ?? 0);
  return computeNutritionTargetsDetail(buildNutritionInputs(data, now, recent));
}

export type AdaptationStepUpdate = {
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
  meals?: readonly Meal[];
  now?: number;
}): AdaptationStepUpdate | undefined {
  const { profile, meals = [], now = Date.now() } = params;
  const { data, targets: oldTargets, macroSplit } = profile;
  if (!data || macroSplit || data.goalReachedAt !== undefined || isProtected(data)) return undefined;
  const start = data.adaptationStartedAt ?? data.phaseStartedAt;
  if (start === undefined) return undefined;

  const detail = getProfileAdaptation(profile, meals, now);
  if (!detail) return undefined;

  // Keep existing calorie target if TDEE hasn't moved, or adopt the newly
  // stepped protein/carb split at the exact calorie target.
  const next = detail.targets;
  if (
    next.protein === oldTargets.protein &&
    next.carbs === oldTargets.carbs &&
    next.fat === oldTargets.fat &&
    next.calories === oldTargets.calories
  ) {
    return undefined;
  }

  // Only step targets upward toward full targets when the ramp week advances
  // (avoid jitter if calories didn't change and protein didn't move by >= 1 g).
  if (Math.abs(next.protein - oldTargets.protein) < 1 && Math.abs(next.calories - oldTargets.calories) < 5) {
    return undefined;
  }

  return { targets: next, week: detail.adaptation.week };
}
