import type { ColorName } from "@/lib/ui/getColor";
import { DAY_MS } from "@/shared/math";

export type PillarBreakdownItem = {
  key: "diet" | "workout" | "recovery" | "hydration";
  label: string;
  tone: "diet" | "workout" | "recovery" | "sleep";
  score: number;
  detail: string;
};

export type HealthOsSummary = {
  score: number;
  hasActivity: boolean;
  pillars: readonly [
    PillarBreakdownItem,
    PillarBreakdownItem,
    PillarBreakdownItem,
    PillarBreakdownItem,
  ];
};

export type HealthOsInput = {
  calories: number;
  targetCalories: number;
  protein: number;
  targetProtein: number;
  qualityScore: number;
  waterMl: number;
  targetWaterMl: number;
  trainedOnDay: boolean;
  workoutActive: boolean;
  hasWorkoutPlan: boolean;
  plannedWorkoutName?: string;
  daysSinceLastWorkout?: number;
  daysSinceWeighIn?: number;
  waterDisplayText: string;
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function clamp100(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(100, Math.max(0, value)));
}

/**
 * Computes the unified HealthOS score (0–100) and 4-pillar breakdown from
 * real logged nutrition, workout activity, recovery cadence, and hydration.
 */
export function computeHealthOsSummary(input: HealthOsInput): HealthOsSummary {
  const hasFood = input.calories > 0;
  const hasWater = input.waterMl > 0;
  const hasActivity = hasFood || hasWater || input.trainedOnDay || input.workoutActive;

  // 1. Diet: calorie alignment + protein progress + nutrient quality
  let dietScore = 0;
  if (hasFood) {
    const calDiff = Math.abs(input.calories - input.targetCalories);
    const calAlign =
      input.targetCalories > 0 ? clamp01(1 - calDiff / Math.max(input.targetCalories, 1)) : 0.7;
    const proteinRatio =
      input.targetProtein > 0 ? clamp01(input.protein / input.targetProtein) : 0.7;
    const qualityRatio = clamp01(input.qualityScore / 100);
    dietScore = clamp100((calAlign * 0.45 + proteinRatio * 0.35 + qualityRatio * 0.2) * 100);
  }
  const dietDetail = hasFood
    ? `${Math.round(input.calories).toLocaleString()} kcal`
    : "Log a meal";

  // 2. Workout: session completed on day, active session, or planned session
  const workoutScore = input.trainedOnDay ? 100 : input.workoutActive ? 65 : 0;
  const workoutDetail = input.trainedOnDay
    ? "Done today"
    : input.workoutActive
      ? "In progress"
      : input.hasWorkoutPlan
        ? input.plannedWorkoutName ?? "Scheduled"
        : "No session";

  // 3. Recovery: readiness from training spacing, weigh-in cadence, and fuel balance
  let recoveryScore = 0;
  let recoveryDetail = "Rest & ready";
  if (hasActivity || input.daysSinceLastWorkout !== undefined) {
    let base = 85;
    if (input.trainedOnDay) {
      base = 78;
      recoveryDetail = "Post-session";
    } else if (input.daysSinceLastWorkout === 1) {
      base = 92;
      recoveryDetail = "Rebuilding";
    } else if (input.daysSinceLastWorkout !== undefined && input.daysSinceLastWorkout >= 2) {
      base = 95;
      recoveryDetail = "Fresh";
    }
    if (input.daysSinceWeighIn !== undefined && input.daysSinceWeighIn > 14) {
      base -= 10;
    }
    if (hasFood && input.targetCalories > 0 && input.calories < input.targetCalories * 0.45) {
      base -= 8;
    }
    recoveryScore = clamp100(base);
  }

  // 4. Hydration: fluid logged against daily target
  const hydrationScore =
    input.targetWaterMl > 0 ? clamp100((input.waterMl / input.targetWaterMl) * 100) : 0;

  const pillars: HealthOsSummary["pillars"] = [
    { key: "diet", label: "Diet", tone: "diet", score: dietScore, detail: dietDetail },
    { key: "workout", label: "Workout", tone: "workout", score: workoutScore, detail: workoutDetail },
    { key: "recovery", label: "Recovery", tone: "recovery", score: recoveryScore, detail: recoveryDetail },
    {
      key: "hydration",
      label: "Hydration",
      tone: "sleep",
      score: hydrationScore,
      detail: input.waterDisplayText,
    },
  ];

  const total = pillars.reduce((sum, p) => sum + p.score, 0);
  return {
    score: Math.round(total / pillars.length),
    hasActivity,
    pillars,
  };
}

/** Whole local calendar days since the latest timestamp on or before `refMs`. */
export function wholeDaysSince(latestMs: number | undefined, refMs: number): number | undefined {
  if (latestMs === undefined || !Number.isFinite(latestMs)) return undefined;
  const diff = refMs - latestMs;
  if (diff < 0) return 0;
  return Math.floor(diff / DAY_MS);
}

export type GreetingSpec = {
  text: string;
  highlight: string;
  tone: ColorName;
};

/** Editorial greeting copy paired with a high-contrast highlighted status word. */
export function getHomeGreeting(params: {
  isToday: boolean;
  hour: number;
  hasFood: boolean;
  overCalories: boolean;
  trainedToday: boolean;
  waterMl: number;
  pastDateLabel: string;
  pastHighlightWord: string;
}): GreetingSpec {
  if (!params.isToday) {
    return {
      text: params.pastDateLabel,
      highlight: params.pastHighlightWord,
      tone: "accent",
    };
  }
  if (params.trainedToday && params.hasFood) {
    return { text: "Strong pace today", highlight: "Strong", tone: "workout" };
  }
  if (params.overCalories) {
    return { text: "Mind the pace today", highlight: "pace", tone: "warning" };
  }
  if (params.hasFood) {
    return { text: "Stay balanced today", highlight: "balanced", tone: "diet" };
  }
  if (params.waterMl > 0) {
    return { text: "Hydrated & ready today", highlight: "Hydrated", tone: "sleep" };
  }
  if (params.hour < 12) {
    return { text: "Good morning, start fresh", highlight: "fresh", tone: "accent" };
  }
  if (params.hour < 17) {
    return { text: "Stay steady today", highlight: "steady", tone: "accent" };
  }
  return { text: "Wind down tonight", highlight: "tonight", tone: "recovery" };
}
