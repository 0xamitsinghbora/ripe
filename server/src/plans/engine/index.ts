import type { MealPlanRequest, MealSwapRequest, WorkoutPlanRequest } from "../../../../shared/api";
import type { DietPlan, DietPlanMeal, WorkoutPlan } from "../../../../shared/plans";
import type { EngineDeps } from "../../../../shared/planning/deps";
import {
  checkMealPlanFeasibility,
  defaultMacros,
  generateRulesMealPlan,
  suggestRulesMealSwaps,
  type MealViolation,
} from "./mealEngine";
import { generateRulesWorkoutPlan, type WorkoutViolation } from "./workoutEngine";

export { checkMealPlanFeasibility };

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
