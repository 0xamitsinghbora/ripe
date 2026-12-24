import type { ProfileData } from "../domain";

export const STEPS_TARGET_MIN = 2000;
export const STEPS_TARGET_MAX = 20000;
export const STEPS_TARGET_STEP = 1000;

export const SLEEP_TARGET_MIN = 6;
export const SLEEP_TARGET_MAX = 10;
export const SLEEP_TARGET_STEP = 0.5;

export type TargetFeedback = "too_high" | "easy";

/**
 * Automatically derives a realistic daily step target from the user's goal,
 * daily movement, and training frequency — so users don't have to pick it manually.
 */
export function computeAutoStepsTarget(
  data?: Pick<ProfileData, "goal" | "dailyMovement" | "activityLevel" | "weeklyWorkouts">,
): number {
  let base = 8000;
  if (data?.goal === "lose") base += 1000;
  if (data?.weeklyWorkouts === "0") base += 1000; // Diet + Steps Only leans on walking.

  if (data?.dailyMovement === "desk") base -= 1000;
  else if (data?.dailyMovement === "on_feet" || data?.dailyMovement === "manual") base += 2000;
  else if (data?.dailyMovement === "walking") base += 1000;
  else if (data?.activityLevel === "sedentary") base -= 1000;
  else if (data?.activityLevel === "very_active") base += 2000;

  return clampStepsTarget(base);
}

/**
 * Automatically derives a daily sleep target (hours). Hard training / fat loss
 * favors slightly more recovery; capped to realistic healthy adult bounds.
 */
export function computeAutoSleepTarget(
  data?: Pick<ProfileData, "goal" | "weeklyWorkouts">,
): number {
  if (data?.weeklyWorkouts === "6+" || (data?.weeklyWorkouts === "3-5" && data.goal === "lose")) {
    return 8;
  }
  return 7.5;
}

export function clampStepsTarget(steps: number): number {
  const rounded = Math.round(steps / 500) * 500;
  return Math.min(STEPS_TARGET_MAX, Math.max(STEPS_TARGET_MIN, rounded));
}

export function clampSleepTarget(hours: number): number {
  const rounded = Math.round(hours * 2) / 2;
  return Math.min(SLEEP_TARGET_MAX, Math.max(SLEEP_TARGET_MIN, rounded));
}

/** Effective daily steps target (saved user-adjusted value, or auto-computed). */
export function resolveStepsTarget(data?: ProfileData): number {
  return data?.stepsTarget !== undefined ? clampStepsTarget(data.stepsTarget) : computeAutoStepsTarget(data);
}

/** Effective daily sleep target in hours (saved user-adjusted value, or auto-computed). */
export function resolveSleepTarget(data?: ProfileData): number {
  return data?.sleepTargetHours !== undefined
    ? clampSleepTarget(data.sleepTargetHours)
    : computeAutoSleepTarget(data);
}

/** Adjusts the steps target in response to user feasibility feedback. */
export function adjustStepsTarget(current: number, feedback: TargetFeedback): number {
  const delta = feedback === "too_high" ? -STEPS_TARGET_STEP : STEPS_TARGET_STEP;
  return clampStepsTarget(current + delta);
}

/** Adjusts the sleep target in response to user feasibility feedback. */
export function adjustSleepTarget(current: number, feedback: TargetFeedback): number {
  const delta = feedback === "too_high" ? -SLEEP_TARGET_STEP : SLEEP_TARGET_STEP;
  return clampSleepTarget(current + delta);
}
