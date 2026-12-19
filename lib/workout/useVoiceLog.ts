import { useCallback, useMemo, useState } from "react";
import { Toast } from "@/components/ui/Toast";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { trackEvent } from "@/lib/analytics";
import { parseVoiceWorkout } from "@/lib/api/client";
import { isOfflineError } from "@/lib/api/errors";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { dayKey } from "@/lib/mealPlan/planDay";
import { haptic } from "@/lib/ui/haptics";
import useWeightUnit from "@/lib/units/useWeightUnit";
import type { VoiceWorkoutParseResponse } from "@/shared/api";
import { parseVoiceWorkoutTranscript } from "@/shared/planning";
import { useWorkoutVoiceInput } from "./useWorkoutVoiceInput";
import {
  buildRecentExercisesContext,
  enqueueVoiceWorkout,
  getQueuedVoiceWorkouts,
  getVoiceExerciseAliases,
  removeQueuedVoiceWorkout,
  updateQueuedVoiceWorkout,
} from "./voiceWorkoutStorage";

/**
 * A workout said or typed in one go: the words, what they were read as, and
 * the ones that wait for a connection.
 */
export default function useVoiceLog() {
  const unit = useWeightUnit();
  const { activeSession, workoutHistory, saveVoiceWorkoutSession, addSpokenSets } = useWorkoutSession();
  const [transcript, setTranscript] = useState("");
  const [isReading, setIsReading] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [workout, setWorkout] = useState<VoiceWorkoutParseResponse | null>(null);
  const [queue, setQueue] = useState(getQueuedVoiceWorkouts);
  /** The waiting workout being read now. */
  const [queueId, setQueueId] = useState<string | null>(null);

  const recentExerciseNames = useMemo(
    () => buildRecentExercisesContext(workoutHistory, 20).map((e) => e.name),
    [workoutHistory],
  );
  const voice = useWorkoutVoiceInput(setTranscript, { continuous: true, recentExerciseNames });
  const { stop, alternatives } = voice;

  const readOnPhone = useCallback(
    (words: string) =>
      parseVoiceWorkoutTranscript({
        transcript: words,
        preferred_unit: unit,
        workout_date: dayKey(new Date()),
        recent_exercises: buildRecentExercisesContext(workoutHistory),
        exercise_aliases: getVoiceExerciseAliases(),
      }),
    [unit, workoutHistory],
  );

  const read = useCallback(
    async (text: string, fromQueue?: string) => {
      const words = text.trim();
      if (!words || isReading) return;
      stop();
      setTranscript(words);
      setQueueId(fromQueue ?? null);
      setIsReading(true);
      setIsOffline(false);
      try {
        const local = readOnPhone(words);
        const isClear = local.exercises.length > 0 && local.ambiguities.length === 0;
        const result = isClear
          ? local
          : await parseVoiceWorkout({
              transcript: words,
              ...(alternatives.length > 0 ? { alternatives } : {}),
              preferred_unit: unit,
              workout_date: dayKey(new Date()),
              recent_exercises: buildRecentExercisesContext(workoutHistory),
              exercise_aliases: getVoiceExerciseAliases(),
            });
        trackEvent("voice_workout_parsed", {
          method: isClear ? "deterministic" : "ai",
          exercise_count: result.exercises.length,
        });
        setWorkout(result);
      } catch (err) {
        if (fromQueue) {
          updateQueuedVoiceWorkout(fromQueue, {
            status: "failed",
            lastError: err instanceof Error ? err.message : "Network error",
          });
          setQueue(getQueuedVoiceWorkouts());
        }
        if (handleAuthRequiredError(err, "Sign in so Ripe can read longer workouts.")) return;
        if (isOfflineError(err)) {
          setIsOffline(true);
          return;
        }
        // The server couldn't read it: what the phone made of it can be corrected by hand.
        const local = readOnPhone(words);
        trackEvent("voice_workout_parsed", { method: "offline_fallback", exercise_count: local.exercises.length });
        setWorkout(local);
      } finally {
        setIsReading(false);
      }
    },
    [alternatives, isReading, readOnPhone, stop, unit, workoutHistory],
  );

  const readOffline = () => {
    const local = readOnPhone(transcript);
    trackEvent("voice_workout_parsed", { method: "offline_fallback", exercise_count: local.exercises.length });
    setIsOffline(false);
    setWorkout(local);
  };

  const forget = (id: string) => {
    removeQueuedVoiceWorkout(id);
    setQueue(getQueuedVoiceWorkouts());
  };

  const saveForLater = () => {
    stop();
    // One that was already waiting keeps its place.
    if (!queueId) {
      enqueueVoiceWorkout({ transcript: transcript.trim(), preferredUnit: unit, workoutDate: dayKey(new Date()) });
      setQueue(getQueuedVoiceWorkouts());
    }
    setTranscript("");
    setQueueId(null);
    setIsOffline(false);
    Toast.show({ text: "Saved. Open it here when you're back online.", variant: "success" });
  };

  /** Adds the sets to the running workout, or saves them as a finished one. */
  const save = () => {
    if (!workout) return;
    haptic.success();
    if (activeSession) addSpokenSets(workout);
    else saveVoiceWorkoutSession(workout, { showCelebration: true });
    if (queueId) forget(queueId);
  };

  return {
    unit,
    voice,
    transcript,
    setTranscript,
    isReading,
    isOffline,
    workout,
    setWorkout,
    queue,
    read,
    readOffline,
    saveForLater,
    forget,
    save,
    isRunning: activeSession !== null,
  };
}
