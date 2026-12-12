import { useMemo } from "react";
import { useSpeechCapture } from "@/lib/speech/useSpeechCapture";
import { buildDietBiasingStrings, cleanDietSpeechText } from "@/shared/planning";

type Options = {
  /** User's top frequent food names (up to 30) for dynamic vocabulary biasing. */
  frequentFoodNames?: readonly string[];
  onFinalTranscript?: (text: string) => void;
};

/**
 * OS-native speech-to-text hook for meal descriptions with dynamic diet
 * vocabulary biasing, 400ms final-phrase retention, and Stage 1+2 cleanup.
 */
export function useVoiceInput(
  onTranscript: (nextText: string) => void,
  options: Options = {},
) {
  const { frequentFoodNames = [], onFinalTranscript } = options;

  const contextualStrings = useMemo(
    () => buildDietBiasingStrings(frequentFoodNames),
    [frequentFoodNames],
  );

  return useSpeechCapture(onTranscript, {
    continuous: false,
    contextualStrings,
    cleanTranscript: cleanDietSpeechText,
    onFinalTranscript,
    logLabel: "Voice input start error",
  });
}
