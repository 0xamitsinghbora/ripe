import type {
  MealPlanRequest,
  MealSwapRequest,
  WorkoutPlanRequest,
} from "../api";
import type { DietPlan, DietPlanMeal, WorkoutPlan } from "../plans";
import type { EngineDeps } from "./deps";
import {
  checkMealPlanFeasibility,
  computeStepFloor,
  defaultMacros,
  generateRulesMealPlan,
  parsePlanConstraintNote,
  suggestRulesMealSwaps,
  type MealViolation,
} from "./mealEngine";
import { generateRulesWorkoutPlan, parseWorkoutConstraintNote, type WorkoutViolation } from "./workoutEngine";
import {
  MAX_BIASING_STRINGS,
  buildDietBiasingStrings,
  buildWorkoutBiasingStrings,
  cleanDietSpeechText,
  cleanWorkoutSpeechText,
  levenshteinDistance,
  pickBestSpeechAlternative,
} from "./sttCleanup";
import {
  parseLiveSetShorthand,
  parseVoiceWorkoutTranscript,
  resolveCanonicalExercise,
  type LiveShorthandResult,
} from "./voiceWorkoutParser";

export type { EngineDeps } from "./deps";
export {
  MAX_BIASING_STRINGS,
  buildDietBiasingStrings,
  buildWorkoutBiasingStrings,
  checkMealPlanFeasibility,
  cleanDietSpeechText,
  cleanWorkoutSpeechText,
  computeStepFloor,
  levenshteinDistance,
  parseLiveSetShorthand,
  parsePlanConstraintNote,
  parseVoiceWorkoutTranscript,
  parseWorkoutConstraintNote,
  pickBestSpeechAlternative,
  resolveCanonicalExercise,
};
export type { LiveShorthandResult };

/**
 * The plan engines' entry points, shared by the server's plan routes and the
 * app, so a plan made offline on the phone is the plan the server would have
 * made. Pure: ids and the timestamp come from `deps`.
 */

export function makeMealPlan(
  request: MealPlanRequest,
  deps: EngineDeps,
): { plan: DietPlan; violations: MealViolation[] } {
  const targetMacros =
    request.targetMacros ?? defaultMacros(request.targetCalories ?? 2000, request.profile?.goal ?? "maintain");
  return generateRulesMealPlan({ ...request, targetMacros }, deps);
}

export function makeMealSwaps(request: MealSwapRequest, deps: EngineDeps, count = 3): DietPlanMeal[] {
  return suggestRulesMealSwaps(request, deps, count);
}

export function makeWorkoutPlan(request: WorkoutPlanRequest = {}): { plan: WorkoutPlan; violations: WorkoutViolation[] } {
  return generateRulesWorkoutPlan(request);
}
