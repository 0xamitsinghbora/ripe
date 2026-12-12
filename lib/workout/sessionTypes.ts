export type WorkoutSetType = "normal" | "warmup" | "dropset" | "failure";

export type WorkoutSet = {
  id: string;
  type: WorkoutSetType;
  setNumber: number;
  weight: number; // Stored in metric kg internally
  reps: number;
  completed: boolean;
  previous?: {
    weight: number;
    reps: number;
  };
  rpe?: number;
  notes?: string;
};

export type WorkoutSessionExercise = {
  instanceId: string; // Unique id for this exercise in the current session
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string; // e.g. "Chest", "Back", "Quads"
  equipment: string; // e.g. "Barbell", "Dumbbell", "Cable", "Machine", "Bodyweight"
  restTimerSeconds: number; // Default rest duration (e.g. 90, 120)
  notes?: string;
  sets: WorkoutSet[];
};

export type PersonalRecord = {
  exerciseName: string;
  type: "1rm" | "max_weight" | "max_reps" | "max_volume";
  value: string;
  previousValue?: string;
};

export type WorkoutSession = {
  id: string;
  title: string;
  startTime: number; // Timestamp ms
  endTime?: number; // Timestamp ms
  durationSeconds: number;
  notes?: string;
  exercises: WorkoutSessionExercise[];
  volumeKg: number;
  totalSets: number;
  totalReps: number;
  prs?: PersonalRecord[];
  routineId?: string;
  routineTitle?: string;
};

export type RoutineExerciseTemplate = {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  equipment: string;
  targetSets: number;
  targetReps: string; // e.g. "8-10"
  restTimerSeconds: number;
  notes?: string;
};

export type WorkoutRoutine = {
  id: string;
  title: string;
  description?: string;
  folder?: string;
  exercises: RoutineExerciseTemplate[];
  lastPerformed?: number; // Timestamp ms
  color?: string;
};

export type RestTimerState = {
  active: boolean;
  remainingSeconds: number;
  totalSeconds: number;
  exerciseName?: string;
};

export const SET_TYPE_LABELS: Record<WorkoutSetType, { label: string; badge: string; color: string }> = {
  normal: { label: "Normal Set", badge: "", color: "#6b7280" },
  warmup: { label: "Warm Up", badge: "W", color: "#f59e0b" },
  dropset: { label: "Drop Set", badge: "D", color: "#8b5cf6" },
  failure: { label: "Failure", badge: "F", color: "#ef4444" },
};
