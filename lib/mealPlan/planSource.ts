import type { MealPlanRequest, MealSwapRequest, WorkoutPlanRequest } from "@/shared/api";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import type { DietPlan, DietPlanMeal, WorkoutPlan } from "@/shared/plans";
import * as api from "../api/client";
import { toSavedRecipeCandidates } from "../db/repositories/recipeRepository";
import generateId from "../db/id";
import { getActiveMealPlan } from "../db/repositories/mealPlanRepository";
import { getActiveWorkoutPlan } from "../db/repositories/workoutPlanRepository";
import { withDeviceFallback } from "./deviceFallback";
import {
  isCachedPlanCompatible,
  isCachedSwapCompatible,
  scaleCachedMealPlan,
  scaleFood,
} from "./offlineMealPlan";

/**
 * Offline fallback when the server is unreachable: scales the user's cached
 * active meal plan only when diet, allergies, and fasting rules still match.
 * Never invents hardcoded templates that could violate allergies or fasts.
 */
function basicOfflineMealPlan(request: MealPlanRequest): DietPlan {
  const cached = getActiveMealPlan();
  if (cached && isCachedPlanCompatible(cached, request)) {
    return scaleCachedMealPlan(cached, request, generateId);
  }
  throw new Error(
    request.fast === "fasting"
      ? "You're offline. Reconnect to generate a fasting-day meal plan."
      : "You're offline. Reconnect to generate a meal plan matching your diet and allergies.",
  );
}

function basicOfflineMealSwaps(request: MealSwapRequest): DietPlanMeal[] {
  const cached = getActiveMealPlan();
  if (!cached || !isCachedSwapCompatible(cached, request)) return [];
  const targetKcal = request.meal.totalCalories || 400;
  const seen = new Set<string>([request.meal.name.toLowerCase()]);
  const out: DietPlanMeal[] = [];
  for (const day of cached.days) {
    for (const candidate of day.meals) {
      const key = candidate.name.toLowerCase();
      if (seen.has(key)) continue;
      if (request.meal.mealType && candidate.mealType && candidate.mealType !== request.meal.mealType) continue;
      seen.add(key);
      const scale = candidate.totalCalories > 0 ? Math.max(0.7, Math.min(1.4, targetKcal / candidate.totalCalories)) : 1;
      const foods = candidate.foods.map((f) => scaleFood(f, scale));
      out.push({
        ...candidate,
        id: generateId(),
        foods,
        totalCalories: Math.round(foods.reduce((s, f) => s + (f.calories ?? macrosToKcal(f.macros)), 0)),
      });
      if (out.length >= 3) return out;
    }
  }
  return out;
}

function basicOfflineWorkoutPlan(request: WorkoutPlanRequest): WorkoutPlan {
  const cached = getActiveWorkoutPlan();
  if (cached && cached.days.length > 0) {
    return { ...cached, createdAt: Date.now() };
  }
  const days = Math.max(1, Math.min(6, request.daysPerWeek ?? 3));
  return {
    createdAt: Date.now(),
    days: Array.from({ length: days }, (_, idx) => ({
      name: idx % 2 === 0 ? "Full Body Foundation A" : "Full Body Foundation B",
      focus: "Full Body",
      exercises: [
        { exerciseId: "bw-squat", name: "Bodyweight Squat", sets: 3, reps: "10-12", restSeconds: 90, notes: "Controlled tempo." },
        { exerciseId: "ex-pushups", name: "Push-Ups", sets: 3, reps: "8-12", restSeconds: 90, notes: "Keep torso braced." },
        { exerciseId: "inverted-row", name: "Inverted Row", sets: 3, reps: "8-12", restSeconds: 90, notes: "Squeeze shoulder blades." },
      ],
    })),
    notes: "Basic offline plan. Reconnect to generate your personalized split.",
  };
}

/**
 * Plans are generated authoritatively on the server; when offline or unreachable,
 * the phone falls back strictly to compatible cached plans (or fails explicitly
 * when diet, allergies, or fasting rules cannot be guaranteed offline).
 */
export function mealPlanFor(request: MealPlanRequest): Promise<DietPlan> {
  const savedRecipes = request.savedRecipes ?? toSavedRecipeCandidates();
  const payload = savedRecipes.length > 0 ? { ...request, savedRecipes } : request;
  return withDeviceFallback(
    () => api.generateMealPlan(payload),
    () => basicOfflineMealPlan(payload),
  );
}

export function mealSwapsFor(request: MealSwapRequest): Promise<DietPlanMeal[]> {
  return withDeviceFallback(
    () => api.suggestMealSwaps(request),
    () => basicOfflineMealSwaps(request),
  );
}

export function workoutPlanFor(request: WorkoutPlanRequest): Promise<WorkoutPlan> {
  return withDeviceFallback(
    () => api.generateWorkoutPlan(request),
    () => basicOfflineWorkoutPlan(request),
  );
}
