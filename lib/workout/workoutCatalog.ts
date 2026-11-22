import type { WorkoutRoutine } from "./sessionTypes";

export type MuscleGroup =
  | "All"
  | "Chest"
  | "Back"
  | "Shoulders"
  | "Biceps"
  | "Triceps"
  | "Quads"
  | "Hamstrings"
  | "Glutes"
  | "Calves"
  | "Core"
  | "Cardio";

export type EquipmentType =
  | "All"
  | "Barbell"
  | "Dumbbell"
  | "Machine"
  | "Cable"
  | "Bodyweight"
  | "Other";

export type CatalogExercise = {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: EquipmentType;
  defaultRestSeconds: number;
};

export const MUSCLE_GROUPS: MuscleGroup[] = [
  "All",
  "Chest",
  "Back",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Calves",
  "Core",
  "Cardio",
];

export const EQUIPMENT_TYPES: EquipmentType[] = [
  "All",
  "Barbell",
  "Dumbbell",
  "Machine",
  "Cable",
  "Bodyweight",
  "Other",
];

export const EXERCISE_CATALOG: CatalogExercise[] = [
  // --- Chest ---
  { id: "ex-bench-press", name: "Barbell Bench Press", muscleGroup: "Chest", equipment: "Barbell", defaultRestSeconds: 120 },
  { id: "ex-incline-bench", name: "Incline Barbell Bench Press", muscleGroup: "Chest", equipment: "Barbell", defaultRestSeconds: 90 },
  { id: "ex-db-bench", name: "Dumbbell Bench Press", muscleGroup: "Chest", equipment: "Dumbbell", defaultRestSeconds: 90 },
  { id: "ex-incline-db-bench", name: "Incline Dumbbell Press", muscleGroup: "Chest", equipment: "Dumbbell", defaultRestSeconds: 90 },
  { id: "ex-cable-fly", name: "Cable Chest Fly", muscleGroup: "Chest", equipment: "Cable", defaultRestSeconds: 60 },
  { id: "ex-pec-deck", name: "Pec Deck Fly (Machine)", muscleGroup: "Chest", equipment: "Machine", defaultRestSeconds: 60 },
  { id: "ex-dips-chest", name: "Chest Dips", muscleGroup: "Chest", equipment: "Bodyweight", defaultRestSeconds: 75 },
  { id: "ex-pushups", name: "Push Up", muscleGroup: "Chest", equipment: "Bodyweight", defaultRestSeconds: 60 },

  // --- Back ---
  { id: "ex-deadlift", name: "Conventional Deadlift", muscleGroup: "Back", equipment: "Barbell", defaultRestSeconds: 150 },
  { id: "ex-barbell-row", name: "Bent-Over Barbell Row", muscleGroup: "Back", equipment: "Barbell", defaultRestSeconds: 90 },
  { id: "ex-db-row", name: "Single-Arm Dumbbell Row", muscleGroup: "Back", equipment: "Dumbbell", defaultRestSeconds: 75 },
  { id: "ex-lat-pulldown", name: "Lat Pulldown (Cable)", muscleGroup: "Back", equipment: "Cable", defaultRestSeconds: 75 },
  { id: "ex-seated-cable-row", name: "Seated Cable Row", muscleGroup: "Back", equipment: "Cable", defaultRestSeconds: 75 },
  { id: "ex-pullup", name: "Pull Up", muscleGroup: "Back", equipment: "Bodyweight", defaultRestSeconds: 90 },
  { id: "ex-chinup", name: "Chin Up", muscleGroup: "Back", equipment: "Bodyweight", defaultRestSeconds: 90 },
  { id: "ex-t-bar-row", name: "T-Bar Row", muscleGroup: "Back", equipment: "Machine", defaultRestSeconds: 75 },
  { id: "ex-face-pull", name: "Face Pull (Cable)", muscleGroup: "Back", equipment: "Cable", defaultRestSeconds: 60 },

  // --- Shoulders ---
  { id: "ex-ohp", name: "Overhead Barbell Press", muscleGroup: "Shoulders", equipment: "Barbell", defaultRestSeconds: 120 },
  { id: "ex-db-shoulder-press", name: "Seated Dumbbell Shoulder Press", muscleGroup: "Shoulders", equipment: "Dumbbell", defaultRestSeconds: 90 },
  { id: "ex-db-lat-raise", name: "Dumbbell Lateral Raise", muscleGroup: "Shoulders", equipment: "Dumbbell", defaultRestSeconds: 60 },
  { id: "ex-cable-lat-raise", name: "Cable Lateral Raise", muscleGroup: "Shoulders", equipment: "Cable", defaultRestSeconds: 60 },
  { id: "ex-rear-delt-fly", name: "Rear Delt Dumbbell Fly", muscleGroup: "Shoulders", equipment: "Dumbbell", defaultRestSeconds: 60 },
  { id: "ex-arnold-press", name: "Arnold Press", muscleGroup: "Shoulders", equipment: "Dumbbell", defaultRestSeconds: 75 },
  { id: "ex-db-shrugs", name: "Dumbbell Shrug", muscleGroup: "Shoulders", equipment: "Dumbbell", defaultRestSeconds: 60 },

  // --- Legs - Quads ---
  { id: "ex-squat", name: "Barbell Back Squat", muscleGroup: "Quads", equipment: "Barbell", defaultRestSeconds: 150 },
  { id: "ex-front-squat", name: "Barbell Front Squat", muscleGroup: "Quads", equipment: "Barbell", defaultRestSeconds: 120 },
  { id: "ex-leg-press", name: "Leg Press", muscleGroup: "Quads", equipment: "Machine", defaultRestSeconds: 90 },
  { id: "ex-hack-squat", name: "Hack Squat", muscleGroup: "Quads", equipment: "Machine", defaultRestSeconds: 90 },
  { id: "ex-bulgarian-split-squat", name: "Bulgarian Split Squat", muscleGroup: "Quads", equipment: "Dumbbell", defaultRestSeconds: 75 },
  { id: "ex-lunges", name: "Walking Dumbbell Lunges", muscleGroup: "Quads", equipment: "Dumbbell", defaultRestSeconds: 75 },
  { id: "ex-leg-extension", name: "Leg Extension (Machine)", muscleGroup: "Quads", equipment: "Machine", defaultRestSeconds: 60 },

  // --- Legs - Hamstrings & Glutes ---
  { id: "ex-rdl", name: "Romanian Deadlift (Barbell)", muscleGroup: "Hamstrings", equipment: "Barbell", defaultRestSeconds: 120 },
  { id: "ex-db-rdl", name: "Dumbbell Romanian Deadlift", muscleGroup: "Hamstrings", equipment: "Dumbbell", defaultRestSeconds: 90 },
  { id: "ex-lying-leg-curl", name: "Lying Leg Curl (Machine)", muscleGroup: "Hamstrings", equipment: "Machine", defaultRestSeconds: 60 },
  { id: "ex-seated-leg-curl", name: "Seated Leg Curl (Machine)", muscleGroup: "Hamstrings", equipment: "Machine", defaultRestSeconds: 60 },
  { id: "ex-hip-thrust", name: "Barbell Hip Thrust", muscleGroup: "Glutes", equipment: "Barbell", defaultRestSeconds: 90 },

  // --- Calves ---
  { id: "ex-standing-calf-raise", name: "Standing Calf Raise", muscleGroup: "Calves", equipment: "Machine", defaultRestSeconds: 45 },
  { id: "ex-seated-calf-raise", name: "Seated Calf Raise", muscleGroup: "Calves", equipment: "Machine", defaultRestSeconds: 45 },

  // --- Biceps ---
  { id: "ex-barbell-curl", name: "Barbell Bicep Curl", muscleGroup: "Biceps", equipment: "Barbell", defaultRestSeconds: 60 },
  { id: "ex-db-curl", name: "Dumbbell Bicep Curl", muscleGroup: "Biceps", equipment: "Dumbbell", defaultRestSeconds: 60 },
  { id: "ex-incline-db-curl", name: "Incline Dumbbell Curl", muscleGroup: "Biceps", equipment: "Dumbbell", defaultRestSeconds: 60 },
  { id: "ex-hammer-curl", name: "Dumbbell Hammer Curl", muscleGroup: "Biceps", equipment: "Dumbbell", defaultRestSeconds: 60 },
  { id: "ex-preacher-curl", name: "Preacher Curl (EZ Bar)", muscleGroup: "Biceps", equipment: "Barbell", defaultRestSeconds: 60 },
  { id: "ex-cable-curl", name: "Cable Bicep Curl", muscleGroup: "Biceps", equipment: "Cable", defaultRestSeconds: 60 },

  // --- Triceps ---
  { id: "ex-tricep-pushdown", name: "Tricep Rope Pushdown", muscleGroup: "Triceps", equipment: "Cable", defaultRestSeconds: 60 },
  { id: "ex-overhead-tricep-ext", name: "Overhead Rope Tricep Extension", muscleGroup: "Triceps", equipment: "Cable", defaultRestSeconds: 60 },
  { id: "ex-skull-crusher", name: "Skull Crusher (EZ Bar)", muscleGroup: "Triceps", equipment: "Barbell", defaultRestSeconds: 75 },
  { id: "ex-close-grip-bench", name: "Close-Grip Bench Press", muscleGroup: "Triceps", equipment: "Barbell", defaultRestSeconds: 90 },

  // --- Core ---
  { id: "ex-hanging-leg-raise", name: "Hanging Leg Raise", muscleGroup: "Core", equipment: "Bodyweight", defaultRestSeconds: 60 },
  { id: "ex-cable-woodchopper", name: "Cable Woodchopper", muscleGroup: "Core", equipment: "Cable", defaultRestSeconds: 45 },
  { id: "ex-plank", name: "Plank", muscleGroup: "Core", equipment: "Bodyweight", defaultRestSeconds: 60 },
  { id: "ex-ab-wheel", name: "Ab Wheel Rollout", muscleGroup: "Core", equipment: "Bodyweight", defaultRestSeconds: 60 },
];

export const DEFAULT_HEVY_ROUTINES: WorkoutRoutine[] = [
  {
    id: "routine-push",
    title: "Push Day",
    description: "Chest, Front/Side Shoulders, and Triceps hypertrophy",
    folder: "Push Pull Legs",
    color: "#3b82f6",
    exercises: [
      { exerciseId: "ex-bench-press", exerciseName: "Barbell Bench Press", muscleGroup: "Chest", equipment: "Barbell", targetSets: 4, targetReps: "8-10", restTimerSeconds: 120, notes: "Touch chest smoothly, drive through feet" },
      { exerciseId: "ex-incline-db-bench", exerciseName: "Incline Dumbbell Press", muscleGroup: "Chest", equipment: "Dumbbell", targetSets: 3, targetReps: "10-12", restTimerSeconds: 90, notes: "30 degree incline for clavicular upper chest" },
      { exerciseId: "ex-db-shoulder-press", exerciseName: "Seated Dumbbell Shoulder Press", muscleGroup: "Shoulders", equipment: "Dumbbell", targetSets: 3, targetReps: "8-10", restTimerSeconds: 90, notes: "Full range of motion overhead" },
      { exerciseId: "ex-cable-fly", exerciseName: "Cable Chest Fly", muscleGroup: "Chest", equipment: "Cable", targetSets: 3, targetReps: "12-15", restTimerSeconds: 60, notes: "Deep stretch and hard 1-sec peak squeeze" },
      { exerciseId: "ex-db-lat-raise", exerciseName: "Dumbbell Lateral Raise", muscleGroup: "Shoulders", equipment: "Dumbbell", targetSets: 4, targetReps: "12-15", restTimerSeconds: 60, notes: "Controlled negative eccentric" },
      { exerciseId: "ex-tricep-pushdown", exerciseName: "Tricep Rope Pushdown", muscleGroup: "Triceps", equipment: "Cable", targetSets: 3, targetReps: "12-15", restTimerSeconds: 60, notes: "Flay rope at bottom for full lock" },
    ],
  },
  {
    id: "routine-pull",
    title: "Pull Day",
    description: "Back, Rear Delts, and Biceps strength and thickness",
    folder: "Push Pull Legs",
    color: "#10b981",
    exercises: [
      { exerciseId: "ex-deadlift", exerciseName: "Conventional Deadlift", muscleGroup: "Back", equipment: "Barbell", targetSets: 3, targetReps: "5-6", restTimerSeconds: 150, notes: "Brace lats, push floor away" },
      { exerciseId: "ex-lat-pulldown", exerciseName: "Lat Pulldown (Cable)", muscleGroup: "Back", equipment: "Cable", targetSets: 4, targetReps: "8-10", restTimerSeconds: 75, notes: "Drive elbows down to hips" },
      { exerciseId: "ex-barbell-row", exerciseName: "Bent-Over Barbell Row", muscleGroup: "Back", equipment: "Barbell", targetSets: 3, targetReps: "8-10", restTimerSeconds: 90, notes: "Torso at 45 degrees, pull to lower belly" },
      { exerciseId: "ex-db-row", exerciseName: "Single-Arm Dumbbell Row", muscleGroup: "Back", equipment: "Dumbbell", targetSets: 3, targetReps: "10-12", restTimerSeconds: 60, notes: "Stretch at bottom, row into pocket" },
      { exerciseId: "ex-face-pull", exerciseName: "Face Pull (Cable)", muscleGroup: "Back", equipment: "Cable", targetSets: 3, targetReps: "15-20", restTimerSeconds: 60, notes: "Thumbs back, external rotation" },
      { exerciseId: "ex-incline-db-curl", exerciseName: "Incline Dumbbell Curl", muscleGroup: "Biceps", equipment: "Dumbbell", targetSets: 3, targetReps: "10-12", restTimerSeconds: 60, notes: "Deep long-head bicep stretch" },
    ],
  },
  {
    id: "routine-legs",
    title: "Legs Day",
    description: "Quads, Hamstrings, Glutes, and Calves powerhouse",
    folder: "Push Pull Legs",
    color: "#f59e0b",
    exercises: [
      { exerciseId: "ex-squat", exerciseName: "Barbell Back Squat", muscleGroup: "Quads", equipment: "Barbell", targetSets: 4, targetReps: "6-8", restTimerSeconds: 150, notes: "Hit parallel depth, knees track toes" },
      { exerciseId: "ex-rdl", exerciseName: "Romanian Deadlift (Barbell)", muscleGroup: "Hamstrings", equipment: "Barbell", targetSets: 3, targetReps: "8-10", restTimerSeconds: 90, notes: "Hinge hips back until stretch in hamstrings" },
      { exerciseId: "ex-leg-press", exerciseName: "Leg Press", muscleGroup: "Quads", equipment: "Machine", targetSets: 3, targetReps: "10-12", restTimerSeconds: 90, notes: "Full range, don't lock knees at top" },
      { exerciseId: "ex-lying-leg-curl", exerciseName: "Lying Leg Curl (Machine)", muscleGroup: "Hamstrings", equipment: "Machine", targetSets: 3, targetReps: "12-15", restTimerSeconds: 60, notes: "Slow 2-second negative" },
      { exerciseId: "ex-standing-calf-raise", exerciseName: "Standing Calf Raise", muscleGroup: "Calves", equipment: "Machine", targetSets: 4, targetReps: "15-20", restTimerSeconds: 45, notes: "1-sec pause at the bottom stretch" },
    ],
  },
  {
    id: "routine-upper",
    title: "Upper Body Power",
    description: "Compound upper body movements for strength & density",
    folder: "Upper / Lower",
    color: "#8b5cf6",
    exercises: [
      { exerciseId: "ex-bench-press", exerciseName: "Barbell Bench Press", muscleGroup: "Chest", equipment: "Barbell", targetSets: 4, targetReps: "6-8", restTimerSeconds: 120 },
      { exerciseId: "ex-barbell-row", exerciseName: "Bent-Over Barbell Row", muscleGroup: "Back", equipment: "Barbell", targetSets: 4, targetReps: "6-8", restTimerSeconds: 90 },
      { exerciseId: "ex-ohp", exerciseName: "Overhead Barbell Press", muscleGroup: "Shoulders", equipment: "Barbell", targetSets: 3, targetReps: "8-10", restTimerSeconds: 90 },
      { exerciseId: "ex-lat-pulldown", exerciseName: "Lat Pulldown (Cable)", muscleGroup: "Back", equipment: "Cable", targetSets: 3, targetReps: "10-12", restTimerSeconds: 75 },
      { exerciseId: "ex-skull-crusher", exerciseName: "Skull Crusher (EZ Bar)", muscleGroup: "Triceps", equipment: "Barbell", targetSets: 3, targetReps: "10-12", restTimerSeconds: 60 },
      { exerciseId: "ex-barbell-curl", exerciseName: "Barbell Bicep Curl", muscleGroup: "Biceps", equipment: "Barbell", targetSets: 3, targetReps: "10-12", restTimerSeconds: 60 },
    ],
  },
  {
    id: "routine-lower",
    title: "Lower Body & Core",
    description: "Leg drive, hip hinge, and abdominal stabilization",
    folder: "Upper / Lower",
    color: "#ec4899",
    exercises: [
      { exerciseId: "ex-squat", exerciseName: "Barbell Back Squat", muscleGroup: "Quads", equipment: "Barbell", targetSets: 4, targetReps: "8-10", restTimerSeconds: 120 },
      { exerciseId: "ex-hip-thrust", exerciseName: "Barbell Hip Thrust", muscleGroup: "Glutes", equipment: "Barbell", targetSets: 3, targetReps: "10-12", restTimerSeconds: 90 },
      { exerciseId: "ex-bulgarian-split-squat", exerciseName: "Bulgarian Split Squat", muscleGroup: "Quads", equipment: "Dumbbell", targetSets: 3, targetReps: "10 / leg", restTimerSeconds: 75 },
      { exerciseId: "ex-seated-leg-curl", exerciseName: "Seated Leg Curl (Machine)", muscleGroup: "Hamstrings", equipment: "Machine", targetSets: 3, targetReps: "12-15", restTimerSeconds: 60 },
      { exerciseId: "ex-hanging-leg-raise", exerciseName: "Hanging Leg Raise", muscleGroup: "Core", equipment: "Bodyweight", targetSets: 3, targetReps: "12-15", restTimerSeconds: 45 },
    ],
  },
];
