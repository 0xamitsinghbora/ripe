import type { WorkoutPlanRequest } from "@/shared/api";
import type { WorkoutPlan } from "@/shared/plans";
import * as api from "../api/client";

export type WorkoutPlanOptions = WorkoutPlanRequest;

/**
 * Generates a personalised workout plan on the server (model first, the
 * rules engine as its fallback). Throws `ApiRequestError` when the server
 * can't be reached.
 */
export function generatePersonalizedWorkoutPlan(options: WorkoutPlanOptions = {}): Promise<WorkoutPlan> {
  return api.generateWorkoutPlan(options);
}
