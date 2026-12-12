import type { MealPlanRequest, MealSwapRequest, WorkoutPlanRequest } from "@/shared/api";
import type { DietPlan, DietPlanMeal, WorkoutPlan } from "@/shared/plans";
import { makeMealPlan, makeMealSwaps, makeWorkoutPlan, type EngineDeps } from "@/shared/planning";
import * as api from "../api/client";
import generateId from "../db/id";
import { plansOnDevice, resolveMealPlan } from "./deviceFallback";

const deviceDeps: EngineDeps = { newId: generateId, now: Date.now };

/**
 * Plans come from the server when it answers, and from the same rules engine
 * on the phone when it can't be reached (ticket 12). The server stays first
 * so an engine fix reaches everyone without an app update.
 */
export async function mealPlanFor(request: MealPlanRequest): Promise<DietPlan> {
  return resolveMealPlan(
    request.profile,
    () => api.generateMealPlan(request),
    () => makeMealPlan(request, deviceDeps).plan
  );
}

export async function mealSwapsFor(request: MealSwapRequest): Promise<DietPlanMeal[]> {
  try {
    return await api.suggestMealSwaps(request);
  } catch (error) {
    if (!plansOnDevice(error, request.profile)) throw error;
    return makeMealSwaps(request, deviceDeps);
  }
}

export async function workoutPlanFor(request: WorkoutPlanRequest): Promise<WorkoutPlan> {
  try {
    return await api.generateWorkoutPlan(request);
  } catch (error) {
    if (!plansOnDevice(error, request.profile)) throw error;
    return makeWorkoutPlan(request).plan;
  }
}
