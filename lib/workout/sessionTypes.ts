export const DEFAULT_REST_SECONDS = 90;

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
  /** What the plan or routine asks for ("8-12", "30 sec"). */
  targetReps?: string;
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
  /** The exercise on screen while it runs, when it was picked. */
  currentId?: string;
  title: string;
  startTime: number; // Timestamp ms
  endTime?: number; // Timestamp ms
  /** When a set was last marked done, so a forgotten workout can end there. */
  lastSetAt?: number;
  durationSeconds: number;
  notes?: string;
  exercises: WorkoutSessionExercise[];
  volumeKg: number;
  totalSets: number;
  totalReps: number;
  prs?: PersonalRecord[];
  routineId?: string;
  routineTitle?: string;
  /** How hard it felt, out of 10: easy 3, just right 6, too hard 9. */
  rpe?: number;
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
  /** The plan's target for the next session, after what was logged before. */
  nextWeightKg?: number;
  nextReps?: number;
};

export type WorkoutRoutine = {
  id: string;
  title: string;
  description?: string;
  sourceUrl?: string;
  sourcePlatform?: string;
  auditVerdict?: "good_fit" | "modify" | "skip_or_caution";
  includeInSuggestions?: boolean;
  exercises: RoutineExerciseTemplate[];
  lastPerformed?: number; // Timestamp ms
  color?: string;
  /** Weekdays it repeats on (0 = Sunday). */
  weekdays?: number[];
};

export type RestTimerState = {
  active: boolean;
  remainingSeconds: number;
  totalSeconds: number;
  /** When it's over. The clock decides, so rest keeps counting with the phone locked. */
  endsAt: number;
  /** Tells one rest from the next. */
  startedAt: number;
  exerciseName?: string;
};

export const SET_TYPE_LABELS: Record<
  WorkoutSetType,
  { label: string; badge: string; tone: "textSecondary" | "warning" | "info" | "danger" }
> = {
  normal: { label: "Normal", badge: "", tone: "textSecondary" },
  warmup: { label: "Warm-up", badge: "W", tone: "warning" },
  dropset: { label: "Drop set", badge: "D", tone: "info" },
  failure: { label: "To failure", badge: "F", tone: "danger" },
};

/** A set counts as logged once it is checked off with reps (bodyweight sets carry no weight). */
export function isSetLogged(set: WorkoutSet): boolean {
  return set.completed && set.reps > 0;
}

/** False for a workout where nothing was checked off: it is discarded, never kept in history. */
export function hasLoggedSets(session: Pick<WorkoutSession, "exercises">): boolean {
  return session.exercises.some((ex) => ex.sets.some(isSetLogged));
}

/**
 * Updates a target set and propagates weight edits downward to uncompleted sets
 * below it, leaving earlier sets and already-completed sets untouched.
 */
export function applySetUpdates(
  sets: WorkoutSet[],
  setId: string,
  updates: Partial<WorkoutSet>,
): WorkoutSet[] {
  const targetIdx = sets.findIndex((s) => s.id === setId);
  if (targetIdx < 0) return sets;

  const nextWeight = updates.weight;
  return sets.map((s, idx) => {
    if (idx === targetIdx) return { ...s, ...updates };
    if (nextWeight !== undefined && idx > targetIdx && !s.completed) {
      return { ...s, weight: nextWeight };
    }
    return s;
  });
}
