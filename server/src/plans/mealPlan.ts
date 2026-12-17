import { randomUUID } from "node:crypto";
import type { MealPlanRequest, MealSwapRequest } from "../../../shared/api";
import type { DietPlan, DietPlanMeal } from "../../../shared/plans";
import type { EngineDeps } from "../../../shared/planning/deps";
import { makeMealPlan, makeMealSwaps } from "./engine";
import { seasonalDropFoodNames } from "./engine/seasonalDrops";

const productionDeps: EngineDeps = { newId: randomUUID, now: Date.now };

/**
 * Generates a meal plan exclusively on the server: the same request always
 * gives the same plan, with no model call.
 */
export function generateMealPlan(options: MealPlanRequest, deps: EngineDeps = productionDeps): DietPlan {
  const month = options.month ?? new Date(deps.now()).getMonth() + 1;
  const enriched: MealPlanRequest =
    options.bandit?.newThisWeekFoods !== undefined
      ? { ...options, month }
      : {
          ...options,
          month,
          bandit: {
            ...options.bandit,
            newThisWeekFoods: seasonalDropFoodNames(month),
          },
        };
  const { plan, violations } = makeMealPlan(enriched, deps);
  if (violations.length > 0) {
    console.warn(JSON.stringify({ event: "plan_quality_miss", kind: "meal", violations }));
  }
  return plan;
}

/**
 * Other meals that could take `meal`'s place: same slot, diet, allergies and
 * budget, sized to the same calories. Made by the rules engine, so they are
 * instant.
 */
export function suggestMealSwaps(request: MealSwapRequest, count = 3, deps: EngineDeps = productionDeps): DietPlanMeal[] {
  return makeMealSwaps(request, deps, count);
}
