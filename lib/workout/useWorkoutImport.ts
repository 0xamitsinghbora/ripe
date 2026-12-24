/**
 * Orchestrates shared workout import, deterministic safety/debunk audit,
 * client-side pain-history merge (never sent to server/cache), one-tap fixes,
 * and saving as a reusable WorkoutRoutine.
 */

import { useCallback, useState } from "react";
import { importWorkoutDebunk } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { isAuthRequiredError } from "@/lib/auth/authHelpers";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { useProfile } from "@/lib/db/hooks";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { auditWorkout, type ExtractedWorkout, type WorkoutAuditFlag, type WorkoutAuditReport } from "@/shared/planning/workoutAudit";
import { getRecentWorkoutPainAlerts } from "./voiceWorkoutStorage";
import { DEFAULT_REST_SECONDS, type RoutineExerciseTemplate, type WorkoutRoutine } from "./sessionTypes";
import type { RecipeExtractionBasis, SharePlatform } from "@/shared/api";
import { haptic } from "@/lib/ui/haptics";

export type WorkoutImportAsk = {
  url?: string;
  rawText?: string;
};

export type WorkoutImportState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "needs_input"; platform: SharePlatform; canonicalUrl?: string; reason: string }
  | {
      status: "done";
      platform: SharePlatform;
      canonicalUrl?: string;
      sourceBasis: Exclude<RecipeExtractionBasis, "json_ld" | "insufficient_text">;
      workout: ExtractedWorkout;
      audit: WorkoutAuditReport;
      generatedByModel: boolean;
    }
  | { status: "error"; message: string };

export function useWorkoutImport() {
  const { data } = useProfile();
  const { workoutHistory, saveRoutine } = useWorkoutSession();
  const [state, setState] = useState<WorkoutImportState>({ status: "idle" });

  const rawLevel = data?.resistanceTrainingExperience;
  const level: "beginner" | "intermediate" | "advanced" =
    rawLevel === "intermediate" || rawLevel === "advanced" ? rawLevel : "beginner";
  const profileContext = {
    level,
    goal: data?.goal,
    equipment: data?.workoutEquipment,
    injuries: data?.injuries,
  };

  const reAudit = (workout: ExtractedWorkout, rawContextText?: string): WorkoutAuditReport => {
    const recentPainNotes = getRecentWorkoutPainAlerts(workoutHistory, 2);
    return auditWorkout(workout, profileContext, { rawContextText, recentPainNotes });
  };

  const check = async (ask: WorkoutImportAsk) => {
    setState({ status: "loading" });
    try {
      const res = await importWorkoutDebunk({ ...ask, profileContext });
      if (res.status === "needs_input") {
        setState({
          status: "needs_input",
          platform: res.platform,
          canonicalUrl: res.canonicalUrl,
          reason: res.reason,
        });
        return;
      }
      const mergedAudit = reAudit(res.workout, ask.rawText);
      haptic.success();
      setState({
        status: "done",
        platform: res.platform,
        canonicalUrl: res.canonicalUrl,
        sourceBasis: res.sourceBasis,
        workout: res.workout,
        audit: mergedAudit,
        generatedByModel: res.generatedByModel,
      });
    } catch (error) {
      if (isAuthRequiredError(error)) {
        openAuthSheet({ reason: "Sign in to check workouts." });
        setState({ status: "error", message: "Sign in to check workouts." });
        return;
      }
      const message =
        error instanceof ApiRequestError && error.message
          ? error.message
          : "Couldn't check that workout right now. Check your connection and try again.";
      setState({ status: "error", message });
    }
  };

  const applyFix = (flag: WorkoutAuditFlag) => {
    if (state.status !== "done" || !flag.suggestedFix || flag.exerciseIndex === undefined) return;
    const idx = flag.exerciseIndex;
    const fix = flag.suggestedFix;
    const exercises = state.workout.exercises.map((ex, i) => {
      if (i !== idx) return ex;
      if (fix.type === "swap") {
        return { ...ex, rawName: fix.exerciseName, exerciseId: fix.exerciseId };
      }
      if (fix.type === "trim_sets") {
        return { ...ex, sets: fix.targetSets };
      }
      return { ...ex, restSeconds: fix.restSeconds };
    });
    const nextWorkout = { ...state.workout, exercises };
    haptic.selection();
    setState({ ...state, workout: nextWorkout, audit: reAudit(nextWorkout) });
  };

  const applyAllFixes = () => {
    if (state.status !== "done") return;
    let exercises = [...state.workout.exercises];
    for (const flag of state.audit.flags) {
      if (!flag.suggestedFix || flag.exerciseIndex === undefined) continue;
      const idx = flag.exerciseIndex;
      const fix = flag.suggestedFix;
      exercises = exercises.map((ex, i) => {
        if (i !== idx) return ex;
        if (fix.type === "swap") {
          return { ...ex, rawName: fix.exerciseName, exerciseId: fix.exerciseId };
        }
        if (fix.type === "trim_sets") {
          return { ...ex, sets: fix.targetSets };
        }
        return { ...ex, restSeconds: fix.restSeconds };
      });
    }
    const nextWorkout = { ...state.workout, exercises };
    haptic.success();
    setState({ ...state, workout: nextWorkout, audit: reAudit(nextWorkout) });
  };

  const updateTitle = (title: string) => {
    if (state.status !== "done") return;
    setState({ ...state, workout: { ...state.workout, title } });
  };

  const updateExerciseSets = (index: number, delta: number) => {
    if (state.status !== "done") return;
    const exercises = state.workout.exercises.map((ex, i) =>
      i === index ? { ...ex, sets: Math.max(1, Math.min(20, ex.sets + delta)) } : ex,
    );
    const nextWorkout = { ...state.workout, exercises };
    haptic.selection();
    setState({ ...state, workout: nextWorkout, audit: reAudit(nextWorkout) });
  };

  const removeExercise = (index: number) => {
    if (state.status !== "done") return;
    const exercises = state.workout.exercises.filter((_, i) => i !== index);
    const nextWorkout = { ...state.workout, exercises };
    setState({ ...state, workout: nextWorkout, audit: reAudit(nextWorkout) });
  };

  const saveCurrentRoutine = (options?: { includeInSuggestions?: boolean }): WorkoutRoutine | null => {
    if (state.status !== "done" || state.workout.exercises.length === 0) return null;
    const templates: RoutineExerciseTemplate[] = state.workout.exercises.map((ex, i) => ({
      exerciseId: ex.exerciseId ?? `custom_${Date.now().toString(36)}_${i}`,
      exerciseName: ex.rawName,
      muscleGroup: ex.muscleGroup ?? "Full body",
      equipment: ex.equipment ?? "bodyweight",
      targetSets: ex.sets,
      targetReps: ex.reps,
      restTimerSeconds: ex.restSeconds ?? DEFAULT_REST_SECONDS,
      ...(ex.notes ? { notes: ex.notes } : {}),
    }));
    const routine: WorkoutRoutine = {
      id: `rt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title: state.workout.title.trim() || "Saved Workout",
      exercises: templates,
      ...(state.canonicalUrl ? { sourceUrl: state.canonicalUrl } : {}),
      sourcePlatform: state.platform,
      auditVerdict: state.audit.verdict,
      includeInSuggestions: options?.includeInSuggestions ?? true,
    };
    saveRoutine(routine);
    haptic.success();
    return routine;
  };

  const loadWatchedWorkout = useCallback(
    (payload: {
      platform: SharePlatform;
      canonicalUrl?: string;
      sourceBasis: Exclude<RecipeExtractionBasis, "json_ld" | "insufficient_text">;
      workout: ExtractedWorkout;
      generatedByModel: boolean;
    }) => {
      const recentPainNotes = getRecentWorkoutPainAlerts(workoutHistory, 2);
      const mergedAudit = auditWorkout(
        payload.workout,
        {
          level,
          goal: data?.goal,
          equipment: data?.workoutEquipment,
          injuries: data?.injuries,
        },
        { recentPainNotes },
      );
      haptic.success();
      setState({
        status: "done",
        platform: payload.platform,
        canonicalUrl: payload.canonicalUrl,
        sourceBasis: payload.sourceBasis,
        workout: payload.workout,
        audit: mergedAudit,
        generatedByModel: payload.generatedByModel,
      });
    },
    [level, data?.goal, data?.injuries, data?.workoutEquipment, workoutHistory],
  );

  return {
    state,
    check,
    loadWatchedWorkout,
    applyFix,
    applyAllFixes,
    updateTitle,
    updateExerciseSets,
    removeExercise,
    saveCurrentRoutine,
  };
}
