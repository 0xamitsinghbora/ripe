import { useMemo } from "react";
import { useWorkoutPlan } from "@/lib/db/hooks";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { EXERCISE_CATALOG } from "@/lib/workout/workoutCatalog";
import { EXERCISE_LIBRARY, type Equipment, type Muscle } from "@/shared/planning/exerciseLibrary";
import { evaluateDeloadTrigger } from "@/shared/planning/progressionEngine";
import type { WorkoutRoutine } from "@/lib/workout/sessionTypes";
import type { WorkoutPlan } from "@/shared/plans";
import { PLAN_ROUTINE_PREFIX, planToday } from "./planToday";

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

  const deload = useMemo(
    () =>
      evaluateDeloadTrigger({
        mesocycleWeek,
        recentSessions: workoutHistory.slice(0, 12).map((s) => ({
          dateMs: s.startTime,
          exercises: s.exercises.map((e) => ({
            exerciseName: e.exerciseName,
            sets: e.sets.map((st) => ({ weightKg: st.weight, reps: st.reps, rpe: st.rpe, completed: st.completed })),
          })),
        })),
      }),
    [mesocycleWeek, workoutHistory],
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

  return { plan, routines, today, deload, setsFor };
}
