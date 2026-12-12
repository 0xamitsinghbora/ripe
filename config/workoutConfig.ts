import { appConfig } from "./appConfig";

export const workoutConfig = {
  /** MMKV key for the workout slice, kept separate from `appConfig.storageKey`. */
  storageKey: `workout-${appConfig.storageKey}`,
  defaultExercises: [
    "Squat",
    "Bench Press",
    "Deadlift",
    "Overhead Press",
    "Barbell Row",
    "Pull-Up",
    "Push-Up",
    "Dip",
    "Lunge",
    "Leg Press",
    "Bicep Curl",
    "Tricep Extension",
    "Hamstring Curl",
    "Calf Raise",
    "Chest Fly",
    "Lat Pulldown",
    "Shoulder Lateral Raise",
    "Plank",
    "Sit-Up",
    "Leg Extension",
  ],
} as const;
