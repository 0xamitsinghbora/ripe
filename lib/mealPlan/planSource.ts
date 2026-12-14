import type { MealPlanRequest, MealSwapRequest, WorkoutPlanRequest } from "@/shared/api";
import type { DietPlan, DietPlanMeal, WorkoutPlan } from "@/shared/plans";
import { makeMealPlan, makeMealSwaps, makeWorkoutPlan, type EngineDeps } from "@/shared/planning";
import * as api from "../api/client";
import generateId from "../db/id";
import { withDeviceFallback } from "./deviceFallback";

const deviceDeps: EngineDeps = { newId: generateId, now: Date.now };

/**
 * Plans come from the server when it answers, and from the same rules engine
 * on the phone when it can't be reached. The server stays first
 * so an engine fix reaches everyone without an app update.
 */
export function mealPlanFor(request: MealPlanRequest): Promise<DietPlan> {
  return withDeviceFallback(
    () => api.generateMealPlan(request),
    () => makeMealPlan(request, deviceDeps).plan
  );
}

export function mealSwapsFor(request: MealSwapRequest): Promise<DietPlanMeal[]> {
  return withDeviceFallback(
    () => api.suggestMealSwaps(request),
    () => makeMealSwaps(request, deviceDeps)
  );
}

export function workoutPlanFor(request: WorkoutPlanRequest): Promise<WorkoutPlan> {
  return withDeviceFallback(
    () => api.generateWorkoutPlan(request),
    () => makeWorkoutPlan(request).plan
  );
}
