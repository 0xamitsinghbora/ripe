import { useMemo } from "react";
import { useSpeechCapture } from "@/lib/speech/useSpeechCapture";
import { buildWorkoutBiasingStrings, cleanWorkoutSpeechText } from "@/shared/planning";

type Options = {
  /** Continuous mode for 30s+ brain dumps; false for 3-4 word live shorthand. */
  continuous?: boolean;
  /** Top recent exercise names to boost recognition accuracy via dynamic biasing. */
  recentExerciseNames?: readonly string[];
  /** Additional context terms (e.g. active exercise name during live shorthand). */
  extraBiasingTerms?: readonly string[];
  onFinalTranscript?: (text: string) => void;
};

/**
 * Gym-focused speech-to-text hook with dynamic vocabulary biasing (top 20
 * recent exercises + core gym terminology), 400ms final-phrase retention,
 * Stage 1+2 post-STT cleanup, and a live recording timer.
 */
export function useWorkoutVoiceInput(
  onTranscript: (nextText: string) => void,
  options: Options = {},
) {
  const {
    continuous = true,
    recentExerciseNames = [],
    extraBiasingTerms = [],
    onFinalTranscript,
  } = options;

  const contextualStrings = useMemo(
    () => buildWorkoutBiasingStrings(recentExerciseNames, extraBiasingTerms),
    [extraBiasingTerms, recentExerciseNames],
  );

  return useSpeechCapture(onTranscript, {
    continuous,
    contextualStrings,
    cleanTranscript: cleanWorkoutSpeechText,
    onFinalTranscript,
    logLabel: "Workout voice input start error",
  });
}
