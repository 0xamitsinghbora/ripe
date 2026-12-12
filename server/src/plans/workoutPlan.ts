import type { WorkoutPlanRequest } from "../../../shared/api";
import type { WorkoutPlan } from "../../../shared/plans";
import { makeWorkoutPlan } from "../../../shared/planning";

/**
 * Generates a personalised weekly plan with the shared rules engine
 * (`shared/planning/workoutEngine.ts`), from the user's level, goal, focus,
 * training days, equipment and session length. No model call (ADR 0005).
 */
export function generateWorkoutPlan(options: WorkoutPlanRequest = {}): WorkoutPlan {
  const { plan, violations } = makeWorkoutPlan(options);
  if (violations.length > 0) {
    console.warn(JSON.stringify({ event: "plan_quality_miss", kind: "workout", violations }));
  }
  return plan;
}
