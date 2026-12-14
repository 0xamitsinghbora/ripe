import { createJsonStore } from "../../storage/mmkv";
import type { WorkoutPlan } from "@/shared/plans";

export const ACTIVE_WORKOUT_PLAN_KEY = "active_workout_plan";

const store = createJsonStore<WorkoutPlan | null>(ACTIVE_WORKOUT_PLAN_KEY, null);
export const getActiveWorkoutPlan = store.get;
export const saveActiveWorkoutPlan = (plan: WorkoutPlan): void => {
  store.save(plan);
};
export const deleteActiveWorkoutPlan = store.clear;
