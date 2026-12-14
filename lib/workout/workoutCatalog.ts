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
