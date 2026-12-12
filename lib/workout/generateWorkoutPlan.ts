import type { WorkoutPlanRequest } from "@/shared/api";
import type { WorkoutPlan } from "@/shared/plans";
import { workoutPlanFor } from "../mealPlan/planSource";

export type WorkoutPlanOptions = WorkoutPlanRequest;

/**
 * Generates a personalised workout plan with the rules engine (no model):
 * on the server, or on the phone when the server can't be reached.
 */
export async function generatePersonalizedWorkoutPlan(options: WorkoutPlanOptions = {}): Promise<WorkoutPlan> {
  const plan = await workoutPlanFor(options);
  return { ...plan, createdAt: plan.createdAt ?? Date.now() };
}
