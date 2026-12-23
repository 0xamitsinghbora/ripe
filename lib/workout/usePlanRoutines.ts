import { useEffect, useMemo, useState } from "react";
import { evaluateWorkoutProgression, readCachedWorkoutProgression } from "@/lib/api/client";
import { useProfile, useWorkoutPlan } from "@/lib/db/hooks";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { WEEK_MS } from "@/shared/math";
import { EXERCISE_LIBRARY } from "@/shared/planning/exerciseLibrary";
import type { DeloadEvaluation, DoubleProgressionRecommendation, WorkoutProgressionRequest } from "@/shared/api";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { PLAN_ROUTINE_PREFIX, planToday } from "./planToday";
import { dayRoutine, targetKey } from "./dayRoutine";
import { capToDumbbells } from "./dumbbellCap";

const DEFAULT_DELOAD: DeloadEvaluation = {
  deloadRecommended: false,
  setScale: 1,
  loadScale: 1,
  stagnantPrimaryLifts: 0,
};

/**
 * The workout plan's days as routines, today's first, so the Routines list
 * carries them the way the Diet tab carries the meal plan's meals. Sets are
 * scaled down while a deload is due.
 */
export default function usePlanRoutines() {
  const plan = useWorkoutPlan();
  const { workoutHistory } = useWorkoutSession();
  const unit = useWeightUnit();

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
        const key = targetKey(ex.name, ex.reps);
        if (seen.has(key)) continue;
        seen.add(key);
        const sessions = workoutHistory.flatMap((s) => {
          const match = s.exercises.find((e) => e.exerciseName.toLowerCase() === lower);
          return match
            ? [{
                dateMs: s.startTime,
                sets: match.sets
                  .filter((st) => st.type !== "warmup")
                  .map((st) => ({
                    weightKg: st.weight,
                    reps: st.reps,
                    rpe: st.rpe,
                    completed: st.completed,
                    type: st.type,
                  })),
              }]
            : [];
        });
        if (sessions.length === 0) continue;
        const lib = EXERCISE_LIBRARY.find((e) => e.name.toLowerCase() === lower);
        exercises.push({
          key,
          compound: lib?.compound ?? true,
          primary: lib?.primary ?? ["chest"],
          equipment: lib?.equipment[0],
          targetRepRange: ex.reps,
          sessions,
        });
      }
    }
    return {
      exercises,
      unit,
      mesocycleWeek,
      recentSessions: workoutHistory.slice(0, 12).map((s) => ({
        dateMs: s.startTime,
        exercises: s.exercises.map((e) => {
          const lib = EXERCISE_LIBRARY.find((ex) => ex.name.toLowerCase() === e.exerciseName.toLowerCase());
          return {
            exerciseName: e.exerciseName,
            primaryCompound: lib?.compound === true,
            sets: e.sets
              .filter((st) => st.type !== "warmup")
              .map((st) => ({
                weightKg: st.weight,
                reps: st.reps,
                rpe: st.rpe,
                completed: st.completed,
                type: st.type,
              })),
          };
        }),
      })),
    };
  }, [mesocycleWeek, plan?.days, unit, workoutHistory]);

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

  const routines = useMemo(() => {
    if (!plan?.days.length) return [];
    const applyDeload = (sets: number) =>
      deload.deloadRecommended ? Math.max(1, Math.round(sets * deload.setScale)) : sets;
    const all = plan.days.map((day, i) => ({
      routine: dayRoutine(day, `${PLAN_ROUTINE_PREFIX}${i}`, applyDeload, progressionTargets),
      dayIndex: i,
    }));
    // Today's day leads; the rest follow in the plan's order from there.
    const n = all.length;
    return all.map((_, k) => all[(today.index + k) % n]);
  }, [plan, deload.deloadRecommended, deload.setScale, today.index, progressionTargets]);

  return { plan, routines, today, deload, progressionTargets };
}
