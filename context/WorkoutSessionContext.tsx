import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { storage, subscribeToKey } from "@/lib/storage/mmkv";
import uuidv4 from "@/lib/utils/uuidv4";
import { useWorkoutContext } from "@/context/WorkoutContext";
import type { LiftLog } from "@/zod/schemas/workout/LiftLogSchema";
import { Toast } from "@/components/ui/Toast";
import type {
  WorkoutSession,
  WorkoutSessionExercise,
  WorkoutSet,
  WorkoutSetType,
  WorkoutRoutine,
  RestTimerState,
  PersonalRecord,
} from "@/lib/workout/sessionTypes";
import type { CatalogExercise } from "@/lib/workout/workoutCatalog";
import { last } from "@/lib/workout/utils/safeAccess";
import { track } from "@/lib/analytics";
import type { VoiceWorkoutParseResponse } from "@/shared/api";
import type { LiveShorthandResult } from "@/shared/planning";
import {
  buildSessionExercisesFromVoice,
  getVoiceExerciseAliases,
  voiceWeightToKg,
} from "@/lib/workout/voiceWorkoutStorage";
import { EXERCISE_CATALOG } from "@/lib/workout/workoutCatalog";

const ACTIVE_SESSION_KEY = "hevy_active_workout_session";
const WORKOUT_HISTORY_KEY = "hevy_workout_history";
const WORKOUT_ROUTINES_KEY = "hevy_workout_routines";

// Ids of the premade routines older builds seeded. Routines are personal
// only now, so these are dropped from saved and synced data.
const RETIRED_PREMADE_ROUTINE_IDS = new Set([
  "routine-push",
  "routine-pull",
  "routine-legs",
  "routine-upper",
  "routine-lower",
]);

function withoutPremadeRoutines(routines: WorkoutRoutine[]): WorkoutRoutine[] {
  return routines.filter((r) => !RETIRED_PREMADE_ROUTINE_IDS.has(r.id));
}

type WorkoutSessionContextValue = {
  activeSession: WorkoutSession | null;
  workoutHistory: WorkoutSession[];
  routines: WorkoutRoutine[];
  restTimer: RestTimerState;
  isWorkoutModalVisible: boolean;
  completedCelebration: WorkoutSession | null;
  setIsWorkoutModalVisible: (visible: boolean) => void;
  setCompletedCelebration: (session: WorkoutSession | null) => void;

  // Session Lifecycle
  startWorkout: (routine?: WorkoutRoutine, customTitle?: string) => void;
  finishWorkout: () => void;
  cancelWorkout: () => void;
  minimizeWorkout: () => void;
  resumeWorkout: () => void;

  // Live Workout Modifications
  updateTitle: (title: string) => void;
  updateNotes: (notes: string) => void;
  addExercise: (exercise: CatalogExercise) => void;
  swapExercise: (
    instanceId: string,
    replacement: {
      exerciseId: string;
      exerciseName: string;
      muscleGroup: string;
      equipment: string;
      startingWeightKg?: number;
    }
  ) => void;
  removeExercise: (instanceId: string) => void;
  reorderExercises: (fromIndex: number, toIndex: number) => void;
  addSet: (instanceId: string) => void;
  removeSet: (instanceId: string, setId: string) => void;
  toggleSetCompleted: (instanceId: string, setId: string) => void;
  updateSet: (instanceId: string, setId: string, updates: Partial<WorkoutSet>) => void;
  updateSetType: (instanceId: string, setId: string, type: WorkoutSetType) => void;

  // Rest Timer Controls
  startRestTimer: (seconds: number, exerciseName?: string) => void;
  adjustRestTimer: (deltaSeconds: number) => void;
  skipRestTimer: () => void;

  // Routine Management
  saveRoutine: (routine: WorkoutRoutine) => void;
  deleteRoutine: (id: string) => void;
  resetWorkoutSessions: () => void;

  // Voice-First Gym Logger
  saveVoiceWorkoutSession: (
    parsed: VoiceWorkoutParseResponse,
    options?: { showCelebration?: boolean; estimatedDurationSeconds?: number },
  ) => WorkoutSession;
  logVoiceShorthandSet: (shorthand: LiveShorthandResult) => {
    exerciseName: string;
    weightDisplay: number;
    unit: "kg" | "lbs";
    reps: number;
    restSeconds: number;
    nextTargetText?: string;
  } | null;

  // Helper
  getLastPerformance: (exerciseName: string) => { weight: number; reps: number } | undefined;
};

const WorkoutSessionContext = createContext<WorkoutSessionContextValue | undefined>(undefined);

export default function WorkoutSessionProvider({ children }: { children: React.ReactNode }) {
  const { setWorkoutData } = useWorkoutContext();

  // 1. Active Session State
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(() => {
    const raw = storage.getString(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as WorkoutSession;
    } catch {
      return null;
    }
  });

  // 2. Workout History
  const [workoutHistory, setWorkoutHistory] = useState<WorkoutSession[]>(() => {
    const raw = storage.getString(WORKOUT_HISTORY_KEY);
    if (!raw) return [];
    try {
      return JSON.parse(raw) as WorkoutSession[];
    } catch {
      return [];
    }
  });

  // 3. Workout Routines
  const [routines, setRoutines] = useState<WorkoutRoutine[]>(() => {
    const raw = storage.getString(WORKOUT_ROUTINES_KEY);
    if (!raw) return [];
    try {
      return withoutPremadeRoutines(JSON.parse(raw) as WorkoutRoutine[]);
    } catch {
      return [];
    }
  });

  // 4. UI Modals
  const [isWorkoutModalVisible, setIsWorkoutModalVisible] = useState(false);
  const [completedCelebration, setCompletedCelebration] = useState<WorkoutSession | null>(null);

  // 5. Rest Timer State
  const [restTimer, setRestTimer] = useState<RestTimerState>({
    active: false,
    remainingSeconds: 0,
    totalSeconds: 0,
  });

  // Sync state to MMKV
  useEffect(() => {
    if (activeSession) {
      storage.set(ACTIVE_SESSION_KEY, JSON.stringify(activeSession));
    } else {
      storage.delete(ACTIVE_SESSION_KEY);
    }
  }, [activeSession]);

  useEffect(() => {
    storage.set(WORKOUT_HISTORY_KEY, JSON.stringify(workoutHistory));
  }, [workoutHistory]);

  useEffect(() => {
    storage.set(WORKOUT_ROUTINES_KEY, JSON.stringify(routines));
  }, [routines]);

  // Follow writes from elsewhere (sync pulling another device's history and
  // routines). A cleared key means the account changed: start empty.
  useEffect(() => {
    const follow = <T,>(
      key: string,
      set: React.Dispatch<React.SetStateAction<T[]>>,
      clean: (items: T[]) => T[] = (items) => items
    ) =>
      subscribeToKey(key, () => {
        const raw = storage.getString(key);
        set((current) => {
          if (raw === JSON.stringify(current)) return current;
          if (!raw) return [];
          try {
            return clean(JSON.parse(raw) as T[]);
          } catch {
            return current;
          }
        });
      });
    const unsubscribeHistory = follow<WorkoutSession>(WORKOUT_HISTORY_KEY, setWorkoutHistory);
    const unsubscribeRoutines = follow<WorkoutRoutine>(WORKOUT_ROUTINES_KEY, setRoutines, withoutPremadeRoutines);
    return () => {
      unsubscribeHistory();
      unsubscribeRoutines();
    };
  }, []);

  // Live Timer ticker for Active Workout duration
  const sessionStart = activeSession?.startTime;
  useEffect(() => {
    if (sessionStart === undefined) return;
    const interval = setInterval(() => {
      setActiveSession((prev) => {
        if (!prev) return null;
        const now = Date.now();
        const durationSeconds = Math.max(0, Math.floor((now - prev.startTime) / 1000));
        return { ...prev, durationSeconds };
      });
    }, 1000);

    return () => { clearInterval(interval); };
  }, [sessionStart]);

  // Rest Timer ticker
  useEffect(() => {
    if (!restTimer.active || restTimer.remainingSeconds <= 0) return;

    const interval = setInterval(() => {
      setRestTimer((prev) => {
        if (!prev.active) return prev;
        const next = prev.remainingSeconds - 1;
        if (next <= 0) {
          Toast.show({
            text: `⏱️ Rest time is up! Ready for next set.`,
            variant: "success",
          });
          return { ...prev, active: false, remainingSeconds: 0 };
        }
        return { ...prev, remainingSeconds: next };
      });
    }, 1000);

    return () => { clearInterval(interval); };
  }, [restTimer.active, restTimer.remainingSeconds]);

  // Helper to look up previous performance from history
  const getLastPerformance = useCallback(
    (exerciseName: string) => {
      for (const session of workoutHistory) {
        const found = session.exercises.find(
          (e) => e.exerciseName.toLowerCase() === exerciseName.toLowerCase()
        );
        if (found) {
          const completedSet = [...found.sets].reverse().find((s) => s.completed && s.weight > 0 && s.reps > 0);
          if (completedSet) {
            return { weight: completedSet.weight, reps: completedSet.reps };
          }
        }
      }
      return undefined;
    },
    [workoutHistory]
  );

  // Start Workout
  const startWorkout = useCallback(
    (routine?: WorkoutRoutine, customTitle?: string) => {
      const now = Date.now();
      const title =
        customTitle ??
        routine?.title ??
        `Workout (${new Date().toLocaleDateString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" })})`;

      const exercises: WorkoutSessionExercise[] = routine
        ? routine.exercises.map((template) => {
            const prev = getLastPerformance(template.exerciseName);
            const sets: WorkoutSet[] = Array.from({ length: template.targetSets || 3 }, (_, i) => ({
              id: uuidv4(),
              type: i === 0 ? "normal" : "normal",
              setNumber: i + 1,
              weight: prev?.weight ?? 0,
              reps: prev?.reps ?? 10,
              completed: false,
              previous: prev,
            }));

            return {
              instanceId: uuidv4(),
              exerciseId: template.exerciseId,
              exerciseName: template.exerciseName,
              muscleGroup: template.muscleGroup,
              equipment: template.equipment,
              restTimerSeconds: template.restTimerSeconds || 90,
              notes: template.notes,
              sets,
            };
          })
        : [];

      const newSession: WorkoutSession = {
        id: uuidv4(),
        title,
        startTime: now,
        durationSeconds: 0,
        exercises,
        volumeKg: 0,
        totalSets: 0,
        totalReps: 0,
        routineId: routine?.id,
        routineTitle: routine?.title,
      };

      setActiveSession(newSession);
      setIsWorkoutModalVisible(true);
      Toast.show({ text: `⚡ Started: ${title}`, variant: "success" });
    },
    [getLastPerformance]
  );

  const minimizeWorkout = useCallback(() => {
    setIsWorkoutModalVisible(false);
  }, []);

  const resumeWorkout = useCallback(() => {
    if (activeSession) {
      setIsWorkoutModalVisible(true);
    }
  }, [activeSession]);

  const cancelWorkout = useCallback(() => {
    setActiveSession(null);
    setIsWorkoutModalVisible(false);
    setRestTimer({ active: false, remainingSeconds: 0, totalSeconds: 0 });
    Toast.show({ text: "Workout discarded" });
  }, []);

  const finalizeAndPersistSession = useCallback(
    (baseSession: WorkoutSession, endTime: number, durationSeconds: number, showCelebration = true): WorkoutSession => {
      let totalVolume = 0;
      let totalSets = 0;
      let totalReps = 0;
      const prs: PersonalRecord[] = [];

      for (const ex of baseSession.exercises) {
        let maxWeightInSession = 0;
        for (const s of ex.sets) {
          if (s.completed && s.weight > 0 && s.reps > 0) {
            totalVolume += s.weight * s.reps;
            totalSets += 1;
            totalReps += s.reps;
            if (s.weight > maxWeightInSession) {
              maxWeightInSession = s.weight;
            }
          }
        }

        if (maxWeightInSession > 0) {
          let historicalMaxWeight = 0;
          for (const past of workoutHistory) {
            const pastEx = past.exercises.find((e) => e.exerciseName === ex.exerciseName);
            if (pastEx) {
              for (const pastSet of pastEx.sets) {
                if (pastSet.completed && pastSet.weight > historicalMaxWeight) {
                  historicalMaxWeight = pastSet.weight;
                }
              }
            }
          }

          if (maxWeightInSession > historicalMaxWeight && historicalMaxWeight > 0) {
            prs.push({
              exerciseName: ex.exerciseName,
              type: "max_weight",
              value: `${maxWeightInSession} kg`,
              previousValue: `${historicalMaxWeight} kg`,
            });
          }
        }
      }

      const completedSession: WorkoutSession = {
        ...baseSession,
        endTime,
        durationSeconds,
        volumeKg: Math.round(totalVolume * 10) / 10,
        totalSets,
        totalReps,
        prs,
      };

      track("workout_completed", {
        duration_s: durationSeconds,
        exercise_count: completedSession.exercises.length,
        set_count: totalSets,
        pr_count: prs.length,
        from_routine: completedSession.routineId !== undefined,
      });

      setWorkoutHistory((prev) => [completedSession, ...prev]);

      const newLiftLogs: LiftLog[] = [];
      for (const ex of completedSession.exercises) {
        for (const s of ex.sets) {
          if (s.completed && s.weight > 0 && s.reps > 0) {
            newLiftLogs.push({
              id: uuidv4(),
              date: new Date(endTime),
              exercise: {
                id: ex.exerciseId,
                name: ex.exerciseName,
                isFavorite: false,
              },
              weight: s.weight,
              reps: s.reps,
            });
          }
        }
      }

      if (newLiftLogs.length > 0) {
        setWorkoutData((prev) => ({
          ...prev,
          liftLogs: [...prev.liftLogs, ...newLiftLogs],
        }));
      }

      if (completedSession.routineId) {
        setRoutines((prev) =>
          prev.map((r) => (r.id === completedSession.routineId ? { ...r, lastPerformed: endTime } : r))
        );
      }

      if (showCelebration) {
        setCompletedCelebration(completedSession);
      }
      return completedSession;
    },
    [workoutHistory, setWorkoutData]
  );

  // Finish Workout
  const finishWorkout = useCallback(() => {
    if (!activeSession) return;
    const endTime = Date.now();
    const durationSeconds = Math.max(1, Math.floor((endTime - activeSession.startTime) / 1000));
    finalizeAndPersistSession(activeSession, endTime, durationSeconds, true);
    setActiveSession(null);
    setIsWorkoutModalVisible(false);
    setRestTimer({ active: false, remainingSeconds: 0, totalSeconds: 0 });
  }, [activeSession, finalizeAndPersistSession]);

  // Save a Voice Brain Dump session directly into history + lift logs
  const saveVoiceWorkoutSession = useCallback(
    (
      parsed: VoiceWorkoutParseResponse,
      options?: { showCelebration?: boolean; estimatedDurationSeconds?: number },
    ): WorkoutSession => {
      const aliases = getVoiceExerciseAliases();
      const exercises = buildSessionExercisesFromVoice(parsed, aliases);
      const todayStr = new Date().toISOString().slice(0, 10);
      const endTime =
        parsed.workout_date && parsed.workout_date !== todayStr
          ? new Date(`${parsed.workout_date}T12:00:00`).getTime() || Date.now()
          : Date.now();
      const totalSets = exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
      const durationSeconds = options?.estimatedDurationSeconds ?? Math.max(600, totalSets * 180);
      const startTime = endTime - durationSeconds * 1000;

      const baseSession: WorkoutSession = {
        id: uuidv4(),
        title: parsed.workout_title?.trim() || "Voice Workout",
        startTime,
        durationSeconds,
        ...(parsed.overall_notes ? { notes: parsed.overall_notes } : {}),
        exercises,
        volumeKg: 0,
        totalSets: 0,
        totalReps: 0,
      };

      return finalizeAndPersistSession(baseSession, endTime, durationSeconds, options?.showCelebration ?? true);
    },
    [finalizeAndPersistSession],
  );

  // Modifications
  const updateTitle = useCallback((title: string) => {
    setActiveSession((prev) => (prev ? { ...prev, title } : null));
  }, []);

  const updateNotes = useCallback((notes: string) => {
    setActiveSession((prev) => (prev ? { ...prev, notes } : null));
  }, []);

  const addExercise = useCallback(
    (exercise: CatalogExercise) => {
      setActiveSession((prev) => {
        if (!prev) return null;
        const prevPerf = getLastPerformance(exercise.name);
        const newEx: WorkoutSessionExercise = {
          instanceId: uuidv4(),
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          muscleGroup: exercise.muscleGroup,
          equipment: exercise.equipment,
          restTimerSeconds: exercise.defaultRestSeconds || 90,
          sets: [
            {
              id: uuidv4(),
              type: "normal",
              setNumber: 1,
              weight: prevPerf?.weight ?? 0,
              reps: prevPerf?.reps ?? 10,
              completed: false,
              previous: prevPerf,
            },
          ],
        };
        return {
          ...prev,
          exercises: [...prev.exercises, newEx],
        };
      });
      Toast.show({ text: `Added ${exercise.name}`, variant: "success" });
    },
    [getLastPerformance]
  );

  const removeExercise = useCallback((instanceId: string) => {
    setActiveSession((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.filter((e) => e.instanceId !== instanceId),
      };
    });
  }, []);

  const swapExercise = useCallback(
    (
      instanceId: string,
      replacement: {
        exerciseId: string;
        exerciseName: string;
        muscleGroup: string;
        equipment: string;
        startingWeightKg?: number;
      },
    ) => {
      setActiveSession((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          exercises: prev.exercises.map((ex) => {
            if (ex.instanceId !== instanceId) return ex;
            const prevPerf = getLastPerformance(replacement.exerciseName);
            const fallbackWeight = replacement.startingWeightKg ?? prevPerf?.weight ?? 0;
            return {
              ...ex,
              exerciseId: replacement.exerciseId,
              exerciseName: replacement.exerciseName,
              muscleGroup: replacement.muscleGroup,
              equipment: replacement.equipment,
              sets: ex.sets.map((s) =>
                s.completed
                  ? s
                  : {
                      ...s,
                      weight: fallbackWeight,
                      previous: prevPerf,
                    },
              ),
            };
          }),
        };
      });
      Toast.show({ text: `Swapped in ${replacement.exerciseName}`, variant: "success" });
    },
    [getLastPerformance],
  );

  const reorderExercises = useCallback((fromIndex: number, toIndex: number) => {
    setActiveSession((prev) => {
      if (!prev) return null;
      const copy = [...prev.exercises];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      return { ...prev, exercises: copy };
    });
  }, []);

  const addSet = useCallback(
    (instanceId: string) => {
      setActiveSession((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          exercises: prev.exercises.map((ex) => {
            if (ex.instanceId !== instanceId) return ex;
            const lastSet = last(ex.sets);
            const newSet: WorkoutSet = {
              id: uuidv4(),
              type: "normal",
              setNumber: ex.sets.length + 1,
              weight: lastSet ? lastSet.weight : 0,
              reps: lastSet ? lastSet.reps : 10,
              completed: false,
              previous: lastSet?.previous,
            };
            return { ...ex, sets: [...ex.sets, newSet] };
          }),
        };
      });
    },
    []
  );

  const removeSet = useCallback((instanceId: string, setId: string) => {
    setActiveSession((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.map((ex) => {
          if (ex.instanceId !== instanceId) return ex;
          const filtered = ex.sets.filter((s) => s.id !== setId);
          const renumbered = filtered.map((s, idx) => ({ ...s, setNumber: idx + 1 }));
          return { ...ex, sets: renumbered };
        }),
      };
    });
  }, []);

  // Rest Timer Controls
  const startRestTimer = useCallback((seconds: number, exerciseName?: string) => {
    setRestTimer({
      active: true,
      remainingSeconds: seconds,
      totalSeconds: seconds,
      exerciseName,
    });
  }, []);

  const adjustRestTimer = useCallback((deltaSeconds: number) => {
    setRestTimer((prev) => {
      if (!prev.active) return prev;
      const next = Math.max(0, prev.remainingSeconds + deltaSeconds);
      return { ...prev, remainingSeconds: next };
    });
  }, []);

  const skipRestTimer = useCallback(() => {
    setRestTimer({ active: false, remainingSeconds: 0, totalSeconds: 0 });
  }, []);

  // Toggle set completed with auto-rest timer trigger
  const toggleSetCompleted = useCallback(
    (instanceId: string, setId: string) => {
      setActiveSession((prev) => {
        if (!prev) return null;
        let shouldStartTimer = false;
        let timerSeconds = 90;
        let exerciseName = "";

        const updated = prev.exercises.map((ex) => {
          if (ex.instanceId !== instanceId) return ex;
          return {
            ...ex,
            sets: ex.sets.map((s) => {
              if (s.id !== setId) return s;
              const nextCompleted = !s.completed;
              if (nextCompleted) {
                shouldStartTimer = true;
                timerSeconds = ex.restTimerSeconds || 90;
                exerciseName = ex.exerciseName;
              }
              return { ...s, completed: nextCompleted };
            }),
          };
        });

        if (shouldStartTimer as boolean) { // set inside the map callback above
          startRestTimer(timerSeconds, exerciseName);
        }

        return { ...prev, exercises: updated };
      });
    },
    [startRestTimer]
  );

  const updateSet = useCallback(
    (instanceId: string, setId: string, updates: Partial<WorkoutSet>) => {
      setActiveSession((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          exercises: prev.exercises.map((ex) => {
            if (ex.instanceId !== instanceId) return ex;
            return {
              ...ex,
              sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...updates } : s)),
            };
          }),
        };
      });
    },
    []
  );

  const updateSetType = useCallback(
    (instanceId: string, setId: string, type: WorkoutSetType) => {
      updateSet(instanceId, setId, { type });
    },
    [updateSet]
  );

  // Routine Management
  const saveRoutine = useCallback((routine: WorkoutRoutine) => {
    setRoutines((prev) => {
      const idx = prev.findIndex((r) => r.id === routine.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = routine;
        return copy;
      }
      return [routine, ...prev];
    });
    Toast.show({ text: `Saved routine: ${routine.title}`, variant: "success" });
  }, []);

  const deleteRoutine = useCallback((id: string) => {
    setRoutines((prev) => prev.filter((r) => r.id !== id));
    Toast.show({ text: "Routine deleted", variant: "error" });
  }, []);

  const resetWorkoutSessions = useCallback(() => {
    setActiveSession(null);
    setWorkoutHistory([]);
    setRoutines([]);
    setIsWorkoutModalVisible(false);
    setCompletedCelebration(null);
    setRestTimer({ active: false, remainingSeconds: 0, totalSeconds: 0 });
  }, []);

  // Phase 2 Live "AirPods-First" Shorthand logging
  const logVoiceShorthandSet = useCallback(
    (shorthand: LiveShorthandResult) => {
      if (!activeSession) return null;

      const weightKg = voiceWeightToKg(shorthand.weight, shorthand.unit);
      const setType: WorkoutSetType =
        shorthand.setType === "warmup"
          ? "warmup"
          : shorthand.setType === "dropset"
            ? "dropset"
            : shorthand.setType === "failure"
              ? "failure"
              : "normal";

      let targetName = shorthand.exerciseName ?? "";
      let restSeconds = 90;

      // Pick matching exercise in session, or first exercise with an uncompleted set, or last exercise
      const matchedInSession = targetName
        ? activeSession.exercises.find((e) => e.exerciseName.toLowerCase() === targetName.toLowerCase())
        : undefined;
      const fallbackActive =
        activeSession.exercises.find((e) => e.sets.some((s) => !s.completed)) ??
        activeSession.exercises[activeSession.exercises.length - 1];

      const targetExercise = matchedInSession ?? (!shorthand.exerciseName ? fallbackActive : undefined);

      if (targetExercise) {
        targetName = targetExercise.exerciseName;
        restSeconds = targetExercise.restTimerSeconds || 90;
        setActiveSession((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            exercises: prev.exercises.map((ex) => {
              if (ex.instanceId !== targetExercise.instanceId) return ex;
              const openIdx = ex.sets.findIndex((s) => !s.completed);
              if (openIdx >= 0) {
                const updatedSets = ex.sets.map((s, idx) =>
                  idx === openIdx
                    ? {
                        ...s,
                        type: setType,
                        weight: weightKg,
                        reps: shorthand.reps,
                        completed: true,
                        ...(shorthand.rpe !== undefined ? { rpe: shorthand.rpe } : {}),
                        ...(shorthand.notes ? { notes: shorthand.notes } : {}),
                      }
                    : s,
                );
                return { ...ex, sets: updatedSets };
              }
              const newSet: WorkoutSet = {
                id: uuidv4(),
                type: setType,
                setNumber: ex.sets.length + 1,
                weight: weightKg,
                reps: shorthand.reps,
                completed: true,
                previous: last(ex.sets)?.previous,
                ...(shorthand.rpe !== undefined ? { rpe: shorthand.rpe } : {}),
                ...(shorthand.notes ? { notes: shorthand.notes } : {}),
              };
              return { ...ex, sets: [...ex.sets, newSet] };
            }),
          };
        });
      } else {
        // Add the spoken exercise directly into the active session with this completed set
        const catalogHit = EXERCISE_CATALOG.find(
          (e) =>
            (shorthand.exerciseId && e.id === shorthand.exerciseId) ||
            e.name.toLowerCase() === targetName.toLowerCase(),
        );
        targetName = catalogHit?.name ?? (targetName || "Voice Exercise");
        restSeconds = catalogHit?.defaultRestSeconds ?? 90;
        const prevPerf = getLastPerformance(targetName);
        const newExercise: WorkoutSessionExercise = {
          instanceId: uuidv4(),
          exerciseId: catalogHit?.id ?? shorthand.exerciseId ?? `custom-${targetName.toLowerCase().replace(/\s+/g, "-")}`,
          exerciseName: targetName,
          muscleGroup: catalogHit?.muscleGroup ?? shorthand.muscleGroup ?? "Other",
          equipment: catalogHit?.equipment ?? shorthand.equipment ?? "Other",
          restTimerSeconds: restSeconds,
          sets: [
            {
              id: uuidv4(),
              type: setType,
              setNumber: 1,
              weight: weightKg,
              reps: shorthand.reps,
              completed: true,
              previous: prevPerf,
              ...(shorthand.rpe !== undefined ? { rpe: shorthand.rpe } : {}),
              ...(shorthand.notes ? { notes: shorthand.notes } : {}),
            },
          ],
        };
        setActiveSession((prev) => (prev ? { ...prev, exercises: [...prev.exercises, newExercise] } : null));
      }

      startRestTimer(restSeconds, targetName);

      // Compute concise progressive overload hint for next set
      const step = shorthand.unit === "lbs" ? 5 : 2.5;
      const nextWeight =
        shorthand.rpe !== undefined && shorthand.rpe <= 8
          ? Math.round((shorthand.weight + step) * 10) / 10
          : shorthand.weight;
      const nextTargetText =
        nextWeight > shorthand.weight
          ? `Next set: aim for ${nextWeight} ${shorthand.unit}`
          : `Next set: match ${shorthand.weight} ${shorthand.unit} × ${shorthand.reps + 1}`;

      return {
        exerciseName: targetName,
        weightDisplay: shorthand.weight,
        unit: shorthand.unit,
        reps: shorthand.reps,
        restSeconds,
        nextTargetText,
      };
    },
    [activeSession, getLastPerformance, startRestTimer],
  );

  const value = useMemo(
    () => ({
      activeSession,
      workoutHistory,
      routines,
      restTimer,
      isWorkoutModalVisible,
      completedCelebration,
      setIsWorkoutModalVisible,
      setCompletedCelebration,
      startWorkout,
      finishWorkout,
      cancelWorkout,
      minimizeWorkout,
      resumeWorkout,
      updateTitle,
      updateNotes,
      addExercise,
      swapExercise,
      removeExercise,
      reorderExercises,
      addSet,
      removeSet,
      toggleSetCompleted,
      updateSet,
      updateSetType,
      startRestTimer,
      adjustRestTimer,
      skipRestTimer,
      saveRoutine,
      deleteRoutine,
      resetWorkoutSessions,
      saveVoiceWorkoutSession,
      logVoiceShorthandSet,
      getLastPerformance,
    }),
    [
      activeSession,
      workoutHistory,
      routines,
      restTimer,
      isWorkoutModalVisible,
      completedCelebration,
      startWorkout,
      finishWorkout,
      cancelWorkout,
      minimizeWorkout,
      resumeWorkout,
      updateTitle,
      updateNotes,
      addExercise,
      swapExercise,
      removeExercise,
      reorderExercises,
      addSet,
      removeSet,
      toggleSetCompleted,
      updateSet,
      updateSetType,
      startRestTimer,
      adjustRestTimer,
      skipRestTimer,
      saveRoutine,
      deleteRoutine,
      resetWorkoutSessions,
      saveVoiceWorkoutSession,
      logVoiceShorthandSet,
      getLastPerformance,
    ]
  );

  return (
    <WorkoutSessionContext.Provider value={value}>
      {children}
    </WorkoutSessionContext.Provider>
  );
}

export function useWorkoutSession() {
  const context = useContext(WorkoutSessionContext);
  if (!context) {
    throw new Error("useWorkoutSession must be used within a WorkoutSessionProvider");
  }
  return context;
}
