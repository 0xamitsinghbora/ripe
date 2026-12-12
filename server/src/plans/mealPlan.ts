import { randomUUID } from "node:crypto";
import type { MealPlanRequest, MealSwapRequest } from "../../../shared/api";
import type { DietPlan, DietPlanMeal } from "../../../shared/plans";
import { makeMealPlan, makeMealSwaps, type EngineDeps } from "../../../shared/planning";

const productionDeps: EngineDeps = { newId: randomUUID, now: Date.now };

/**
 * Generates a meal plan with the shared rules engine (`shared/planning/`):
 * the same request always gives the same plan, with no model call (ADR 0005).
 * The app runs the same engine when it can't reach the server.
 */
export function generateMealPlan(options: MealPlanRequest, deps: EngineDeps = productionDeps): DietPlan {
  const { plan, violations } = makeMealPlan(options, deps);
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
