import { useEffect, useMemo, useState } from "react";
import { evaluateWorkoutProgression, readCachedWorkoutProgression } from "@/lib/api/client";
import { useProfile, useWorkoutPlan } from "@/lib/db/hooks";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { EXERCISE_CATALOG } from "@/lib/workout/workoutCatalog";
import { EXERCISE_LIBRARY, type Equipment, type Muscle } from "@/shared/planning/exerciseLibrary";
import type { DeloadEvaluation, DoubleProgressionRecommendation, WorkoutProgressionRequest } from "@/shared/api";
import type { WorkoutRoutine } from "@/lib/workout/sessionTypes";
import type { WorkoutPlan } from "@/shared/plans";
import { PLAN_ROUTINE_PREFIX, planToday } from "./planToday";
import { capToDumbbells } from "./dumbbellCap";

const DEFAULT_DELOAD: DeloadEvaluation = {
  deloadRecommended: false,
  setScale: 1,
  loadScale: 1,
  stagnantPrimaryLifts: 0,
};

const WEEK_MS = 7 * 86_400_000;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Library muscle ("back") to the session's label ("Back"). */
const toMuscleGroup = (m: Muscle | undefined) => (m ? capitalize(m) : "Other");

/** Library kit to the session's labels; the session has no kettlebell or band. */
const toEquipmentType = (e: Equipment | undefined) =>
  !e || e === "kettlebell" || e === "band" ? "Other" : capitalize(e);

/** A plan day as a routine, its exercises and targets prefilled. */
function planDayRoutine(
  plan: WorkoutPlan,
  dayIdx: number,
  setsFor: (sets: number) => number = (s) => s,
): WorkoutRoutine {
  const day = plan.days[dayIdx];
  return {
    id: `${PLAN_ROUTINE_PREFIX}${dayIdx}`,
    title: day.name,
    description: day.focus,
    exercises: day.exercises.map((ex) => {
      const hit = EXERCISE_CATALOG.find(
        (e) => (ex.exerciseId && e.id === ex.exerciseId) || e.name.toLowerCase() === ex.name.toLowerCase(),
      );
      // Plan exercises come from the planning library; most also exist in the
      // logging catalog, and the rest borrow their muscle and kit from the library.
      const lib = hit
        ? undefined
        : EXERCISE_LIBRARY.find(
            (e) => (ex.exerciseId && e.id === ex.exerciseId) || e.name.toLowerCase() === ex.name.toLowerCase(),
          );
      return {
        exerciseId: hit?.id ?? ex.exerciseId ?? lib?.id ?? `custom-${ex.name.toLowerCase().replace(/\s+/g, "-")}`,
        exerciseName: hit?.name ?? ex.name,
        muscleGroup: hit?.muscleGroup ?? toMuscleGroup(lib?.primary[0]),
        equipment: hit?.equipment ?? toEquipmentType(lib?.equipment[0]),
        targetSets: setsFor(ex.sets),
        targetReps: ex.reps,
        restTimerSeconds: ex.restSeconds,
        // ex.notes is a coaching cue, not the lifter's note: copied in, it is saved
        // with the session and read back as a pain alert or "last session note".
      };
    }),
  };
}

/**
 * The workout plan's days as routines, today's first, so the Routines list
 * carries them the way the Diet tab carries the meal plan's meals. Sets are
 * scaled down while a deload is due.
 */
export default function usePlanRoutines() {
  const plan = useWorkoutPlan();
  const { workoutHistory } = useWorkoutSession();

  const mesocycleWeek = useMemo(() => {
    if (plan?.createdAt && Number.isFinite(plan.createdAt)) {
      return Math.max(1, Math.floor((Date.now() - plan.createdAt) / WEEK_MS) + 1);
    }
    const weeks = new Set(workoutHistory.map((s) => Math.floor(s.startTime / WEEK_MS)));
    return Math.max(1, weeks.size);
  }, [plan?.createdAt, workoutHistory]);

  const progressionRequest = useMemo<WorkoutProgressionRequest | null>(() => {
    if (!plan?.days.length && workoutHistory.length === 0) return null;
    const exercises: NonNullable<WorkoutProgressionRequest["exercises"]> = [];
    const seen = new Set<string>();
    for (const day of plan?.days ?? []) {
      for (const ex of day.exercises) {
        const lower = ex.name.toLowerCase();
        const key = `${lower}::${ex.reps}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const sessions = workoutHistory.flatMap((s) => {
          const match = s.exercises.find((e) => e.exerciseName.toLowerCase() === lower);
          return match
            ? [{
                dateMs: s.startTime,
                sets: match.sets.map((st) => ({ weightKg: st.weight, reps: st.reps, rpe: st.rpe, completed: st.completed })),
              }]
            : [];
        });
        if (sessions.length === 0) continue;
        const lib = EXERCISE_LIBRARY.find((e) => e.name.toLowerCase() === lower);
        exercises.push({
          key,
          compound: lib?.compound ?? true,
          primary: lib?.primary ?? ["chest"],
          targetRepRange: ex.reps,
          sessions,
        });
      }
    }
    return {
      exercises,
      mesocycleWeek,
      recentSessions: workoutHistory.slice(0, 12).map((s) => ({
        dateMs: s.startTime,
        exercises: s.exercises.map((e) => ({
          exerciseName: e.exerciseName,
          sets: e.sets.map((st) => ({ weightKg: st.weight, reps: st.reps, rpe: st.rpe, completed: st.completed })),
        })),
      })),
    };
  }, [mesocycleWeek, plan?.days, workoutHistory]);

  const [serverEval, setServerEval] = useState<{
    deload: DeloadEvaluation;
    targets: Record<string, DoubleProgressionRecommendation>;
  }>(() => {
    const cached = progressionRequest ? readCachedWorkoutProgression(progressionRequest) : null;
    return cached ? { deload: cached.deload, targets: cached.targets } : { deload: DEFAULT_DELOAD, targets: {} };
  });

  useEffect(() => {
    if (!progressionRequest) {
      setServerEval({ deload: DEFAULT_DELOAD, targets: {} });
      return;
    }
    const cached = readCachedWorkoutProgression(progressionRequest);
    if (cached) {
      setServerEval({ deload: cached.deload, targets: cached.targets });
      return;
    }
    let active = true;
    void evaluateWorkoutProgression({ ...progressionRequest, nowMs: Date.now() })
      .then((res) => {
        if (active) setServerEval({ deload: res.deload, targets: res.targets });
      })
      .catch(() => {
        // Offline / server down: keep safe non-deload defaults on device.
      });
    return () => {
      active = false;
    };
  }, [progressionRequest]);

  const deload = serverEval.deload;
  const maxDumbbellKg = useProfile().data?.maxDumbbellKg;
  const progressionTargets = useMemo(
    () => capToDumbbells(serverEval.targets, maxDumbbellKg),
    [serverEval.targets, maxDumbbellKg],
  );

  const today = useMemo(() => planToday(plan, workoutHistory), [plan, workoutHistory]);

  const scaleSets = (sets: number) =>
    deload.deloadRecommended ? Math.max(1, Math.round(sets * deload.setScale)) : sets;
  const setsFor = scaleSets;

  const routines = useMemo(() => {
    if (!plan?.days.length) return [];
    const applyDeload = (sets: number) =>
      deload.deloadRecommended ? Math.max(1, Math.round(sets * deload.setScale)) : sets;
    const all = plan.days.map((_, i) => ({ routine: planDayRoutine(plan, i, applyDeload), dayIndex: i }));
    // Today's day leads; the rest follow in the plan's order from there.
    const n = all.length;
    return all.map((_, k) => all[(today.index + k) % n]);
  }, [plan, deload.deloadRecommended, deload.setScale, today.index]);

  return { plan, routines, today, deload, setsFor, progressionTargets };
}
