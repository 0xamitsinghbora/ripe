import type {
  MealFeasibilityResult,
  MealPlanRequest,
  MealSwapRequest,
  ParsePlanConstraintsResponse,
  ParseWorkoutConstraintsResponse,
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
  DIET_BIASING_STRINGS,
  MAX_BIASING_STRINGS,
  WORKOUT_BIASING_STRINGS,
  buildDietBiasingStrings,
  buildWorkoutBiasingStrings,
  cleanDietSpeechText,
  cleanWorkoutSpeechText,
  levenshteinDistance,
  parseDietTranscript,
  pickBestSpeechAlternative,
  replaceSpokenNumbers,
  type ParsedDietItem,
  type ParsedDietLog,
} from "./sttCleanup";
import {
  VOICE_GYM_SPEECH_HINTS,
  parseLiveSetShorthand,
  parseVoiceWorkoutTranscript,
  resolveCanonicalExercise,
  type LiveShorthandResult,
} from "./voiceWorkoutParser";

export type { EngineDeps } from "./deps";
export {
  DIET_BIASING_STRINGS,
  MAX_BIASING_STRINGS,
  VOICE_GYM_SPEECH_HINTS,
  WORKOUT_BIASING_STRINGS,
  buildDietBiasingStrings,
  buildWorkoutBiasingStrings,
  checkMealPlanFeasibility,
  cleanDietSpeechText,
  cleanWorkoutSpeechText,
  computeStepFloor,
  levenshteinDistance,
  parseDietTranscript,
  parseLiveSetShorthand,
  parsePlanConstraintNote,
  parseVoiceWorkoutTranscript,
  parseWorkoutConstraintNote,
  pickBestSpeechAlternative,
  replaceSpokenNumbers,
  resolveCanonicalExercise,
};
export type {
  LiveShorthandResult,
  MealFeasibilityResult,
  ParsePlanConstraintsResponse,
  ParseWorkoutConstraintsResponse,
  ParsedDietItem,
  ParsedDietLog,
};

/**
 * The plan engines' entry points, shared by the server's plan routes and the
 * app, so a plan made offline on the phone is the plan the server would have
 * made (ticket 12, ADR 0005). Pure: ids and the timestamp come from `deps`.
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
