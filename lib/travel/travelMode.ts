import type { ProfileData, TravelSettings } from "@/shared/domain";
import type { DietPlan, WorkoutPlan } from "@/shared/plans";
import { activeWorkoutKit, DEFAULT_TRAVEL_SETTINGS, profileForTravel } from "@/shared/plans/travel";
import type { MealPlanOptions } from "../mealPlan/generateMealPlan";
import { readJson, storage, writeJson } from "../storage/mmkv";
import {
  deleteActiveMealPlan,
  getActiveMealPlan,
  saveActiveMealPlan,
} from "../db/repositories/mealPlanRepository";
import {
  deleteActiveWorkoutPlan,
  getActiveWorkoutPlan,
  saveActiveWorkoutPlan,
} from "../db/repositories/workoutPlanRepository";
import { getProfile, updateProfileData } from "../db/repositories/profileRepository";

export { activeWorkoutKit, DEFAULT_TRAVEL_SETTINGS };

const HOME_MEAL_BACKUP_KEY = "travel_home_meal_backup";
const HOME_WORKOUT_BACKUP_KEY = "travel_home_workout_backup";

export function applyTravelMealOptions(
  options: MealPlanOptions,
  travel: TravelSettings | undefined
): MealPlanOptions {
  if (!travel?.active || !options.profile) return options;
  return { ...options, profile: profileForTravel(options.profile, travel) };
}

function writeBackup(key: string, value: DietPlan | WorkoutPlan | null): void {
  if (value) writeJson(key, value);
  else storage.delete(key);
}

export function enableTravelMode(settings: Omit<TravelSettings, "active">): void {
  const profile = getProfile();
  if (!profile.data) return;
  if (!profile.data.travel?.active) {
    writeBackup(HOME_MEAL_BACKUP_KEY, getActiveMealPlan());
    writeBackup(HOME_WORKOUT_BACKUP_KEY, getActiveWorkoutPlan());
  }
  const next: ProfileData = {
    ...profile.data,
    travel: { ...settings, active: true },
  };
  updateProfileData(next);
}

export function disableTravelMode(): void {
  const profile = getProfile();
  if (!profile.data) return;

  const homeMeal = readJson<DietPlan | null>(HOME_MEAL_BACKUP_KEY, null);
  const homeWorkout = readJson<WorkoutPlan | null>(HOME_WORKOUT_BACKUP_KEY, null);
  if (homeMeal) saveActiveMealPlan(homeMeal);
  else deleteActiveMealPlan();
  if (homeWorkout) saveActiveWorkoutPlan(homeWorkout);
  else deleteActiveWorkoutPlan();

  storage.delete(HOME_MEAL_BACKUP_KEY);
  storage.delete(HOME_WORKOUT_BACKUP_KEY);

  const prev = profile.data.travel ?? DEFAULT_TRAVEL_SETTINGS;
  updateProfileData({
    ...profile.data,
    travel: { ...prev, active: false },
  });
}

export function clearTravelBackups(): void {
  storage.delete(HOME_MEAL_BACKUP_KEY);
  storage.delete(HOME_WORKOUT_BACKUP_KEY);
}
