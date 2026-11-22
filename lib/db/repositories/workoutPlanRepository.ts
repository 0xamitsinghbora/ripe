import { storage } from "../../storage/mmkv";
import type { WorkoutPlan } from "../../server/types";

const ACTIVE_WORKOUT_PLAN_KEY = "active_workout_plan";

export function getActiveWorkoutPlan(): WorkoutPlan | null {
  const raw = storage.getString(ACTIVE_WORKOUT_PLAN_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as WorkoutPlan;
  } catch {
    return null;
  }
}

export function saveActiveWorkoutPlan(plan: WorkoutPlan): void {
  storage.set(ACTIVE_WORKOUT_PLAN_KEY, JSON.stringify(plan));
}

export function deleteActiveWorkoutPlan(): void {
  storage.delete(ACTIVE_WORKOUT_PLAN_KEY);
}
