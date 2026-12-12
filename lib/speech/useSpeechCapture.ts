import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { getLocales } from "expo-localization";
import type {
  ExpoSpeechRecognitionModuleType,
  ExpoSpeechRecognitionOptions,
} from "expo-speech-recognition/build/ExpoSpeechRecognitionModule.types";
import { Toast } from "@/components/ui/Toast";
import { useTranslation } from "@/lib/i18n";
import { mergeSpeechTranscript, speechLocaleFor, voiceErrorKey } from "@/lib/meal/voiceMeal";
import {
  resolveSpeechOptions,
  selectFallbackOptions,
  type ResolvedSpeechOptions,
} from "@/lib/speech/resolveSpeechOptions";
import { haptic } from "@/lib/ui/haptics";
import logError from "@/lib/utils/logError";
import { pickBestSpeechAlternative } from "@/shared/planning";

const speechModule =
  requireOptionalNativeModule<ExpoSpeechRecognitionModuleType>("ExpoSpeechRecognition");

/** Spec §6.3: retain latest partial transcript if engine doesn't emit final within 400ms. */
const FINAL_RETENTION_TIMEOUT_MS = 400;

/** Spec §8: auto-stop if no speech is detected within 5 seconds. */
const NO_SPEECH_TIMEOUT_MS = 5000;

export type SpeechCaptureConfig = {
  /** Continuous mode for 30s+ brain dumps; false for short phrases. */
  continuous: boolean;
  /** Dynamic biasing hints (< 100 short phrases). */
  contextualStrings: readonly string[];
  /** Optional Stage 1+2 post-STT cleanup run on finalized transcript segments. */
  cleanTranscript?: (raw: string) => string;
  /** Called once a finalized (or retained partial) transcript is ready. */
  onFinalTranscript?: (text: string) => void;
  /** Log label for unexpected native errors. */
  logLabel?: string;
};

/**
 * Unified OS-native `VoiceLoggerService` capture hook implementing:
 * - Dynamic vocabulary biasing (`contextualStrings` / `EXTRA_BIASING_STRINGS`)
 * - Live partial streaming + 400ms final-phrase retention on Stop
 * - 5-second silence auto-stop with subtle prompt
 * - Permission-denied state with deep-link to OS App Settings
 * - Graceful offline fallback when network recognition fails
 */
export function useSpeechCapture(
  onTranscript: (nextText: string) => void,
  config: SpeechCaptureConfig,
) {
  const { continuous, contextualStrings, cleanTranscript, onFinalTranscript, logLabel } = config;
  const { t, language } = useTranslation();

  const [isListening, setIsListening] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [alternatives, setAlternatives] = useState<string[]>([]);

  const prefixRef = useRef("");
  const latestSpokenRef = useRef("");
  const latestRawAlternativesRef = useRef<string[]>([]);
  const hasFinalSegmentRef = useRef(false);
  const hasAnySpeechRef = useRef(false);
  const listeningRef = useRef(false);
  const isStoppingRef = useRef(false);
  const continueAfterEndRef = useRef(false);
  const resolvedRef = useRef<ResolvedSpeechOptions | null>(null);
  const retriedFallbackRef = useRef(false);
  const pendingFallbackRef = useRef<ExpoSpeechRecognitionOptions | null>(null);
  const startAttemptRef = useRef(0);

  const retentionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const contextualStringsRef = useRef(contextualStrings);
  const cleanTranscriptRef = useRef(cleanTranscript);
  const onTranscriptRef = useRef(onTranscript);
  const onFinalRef = useRef(onFinalTranscript);
  const tRef = useRef(t);

  useEffect(() => {
    contextualStringsRef.current = contextualStrings;
  }, [contextualStrings]);

  useEffect(() => {
    cleanTranscriptRef.current = cleanTranscript;
  }, [cleanTranscript]);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const clearRetentionTimer = useCallback(() => {
    if (retentionTimerRef.current) {
      clearTimeout(retentionTimerRef.current);
      retentionTimerRef.current = null;
    }
  }, []);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const commitFinalText = useCallback((rawSpoken: string) => {
    const cleanedSpoken = cleanTranscriptRef.current
      ? cleanTranscriptRef.current(rawSpoken)
      : rawSpoken.trim();
    const merged = cleanedSpoken
      ? mergeSpeechTranscript(prefixRef.current, cleanedSpoken)
      : prefixRef.current;

    prefixRef.current = merged;
    latestSpokenRef.current = "";
    hasFinalSegmentRef.current = true;

    const rawAlts = latestRawAlternativesRef.current;
    if (rawAlts.length > 0) {
      const uniqueAlts = Array.from(
        new Set(
          rawAlts
            .map((raw) => (cleanTranscriptRef.current ? cleanTranscriptRef.current(raw) : raw.trim()))
            .filter(Boolean),
        ),
      ).slice(0, 5);
      setAlternatives(uniqueAlts);
    }
    latestRawAlternativesRef.current = [];

    if (cleanedSpoken) {
      onTranscriptRef.current(merged);
      onFinalRef.current?.(merged);
    }
  }, []);

  const armSilenceTimer = useCallback(() => {
    clearSilenceTimer();
    silenceTimerRef.current = setTimeout(() => {
      if (!listeningRef.current || isStoppingRef.current) return;
      const hasSpoken = hasAnySpeechRef.current || Boolean(latestSpokenRef.current.trim());
      isStoppingRef.current = true;
      listeningRef.current = false;
      setIsListening(false);
      speechModule?.stop();

      if (!hasSpoken) {
        haptic.warning();
        Toast.show({ text: tRef.current("voiceWorkout.noSpeechHint"), variant: "default" });
      }
    }, NO_SPEECH_TIMEOUT_MS);
  }, [clearSilenceTimer]);

  useEffect(() => {
    if (!isListening) {
      setElapsedSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [isListening]);

  useEffect(() => {
    if (!speechModule) return;

    const onStart = speechModule.addListener("start", () => {
      isStoppingRef.current = false;
      listeningRef.current = true;
      setIsListening(true);
      armSilenceTimer();
    });

    const onSpeechStart = speechModule.addListener("speechstart", () => {
      armSilenceTimer();
    });

    const onResult = speechModule.addListener("result", (event) => {
      const rawAlts = event.results
        .map((r) => r.transcript.trim())
        .filter(Boolean)
        .slice(0, 5);
      const spoken = event.isFinal
        ? pickBestSpeechAlternative(event.results, contextualStringsRef.current)
        : (event.results[0]?.transcript ?? "");
      if (spoken.trim()) {
        armSilenceTimer();
        hasAnySpeechRef.current = true;
        latestSpokenRef.current = spoken;
        latestRawAlternativesRef.current = rawAlts;
        hasFinalSegmentRef.current = event.isFinal;

        if (event.isFinal) {
          clearRetentionTimer();
          commitFinalText(spoken);
          if (continuous && !isStoppingRef.current && Platform.OS === "android") {
            // Native continuous=false uses standard dictation (not Domain: CAPTION);
            // seamlessly continue listening for the next phrase until user taps Stop.
            continueAfterEndRef.current = true;
          } else if (!continuous || isStoppingRef.current) {
            clearSilenceTimer();
            listeningRef.current = false;
            setIsListening(false);
          }
        } else {
          const preview = mergeSpeechTranscript(prefixRef.current, spoken);
          onTranscriptRef.current(preview);
        }
      }
    });

    const onError = speechModule.addListener("error", (event) => {
      clearSilenceTimer();
      clearRetentionTimer();
      continueAfterEndRef.current = false;

      if (isStoppingRef.current || event.error === "aborted") {
        if (!hasFinalSegmentRef.current && latestSpokenRef.current.trim()) {
          commitFinalText(latestSpokenRef.current);
        }
        pendingFallbackRef.current = null;
        listeningRef.current = false;
        setIsListening(false);
        return;
      }

      if (continuous && (event.error === "no-speech" || event.error === "speech-timeout") && hasAnySpeechRef.current) {
        // User paused after dictating phrases in continuous mode: stop gracefully without error toast.
        pendingFallbackRef.current = null;
        listeningRef.current = false;
        setIsListening(false);
        return;
      }

      const resolved = resolvedRef.current;
      const nextFallback = resolved
        ? selectFallbackOptions(event.error, resolved, retriedFallbackRef.current)
        : null;
      if (nextFallback) {
        retriedFallbackRef.current = true;
        pendingFallbackRef.current = nextFallback;
        return;
      }

      pendingFallbackRef.current = null;
      listeningRef.current = false;
      setIsListening(false);
      haptic.warning();
      Toast.show({ text: tRef.current(voiceErrorKey(event.error)), variant: "error" });
    });

    const onEnd = speechModule.addListener("end", () => {
      clearSilenceTimer();
      clearRetentionTimer();

      const fallback = pendingFallbackRef.current;
      if (fallback && !isStoppingRef.current) {
        pendingFallbackRef.current = null;
        continueAfterEndRef.current = false;
        listeningRef.current = true;
        setIsListening(true);
        speechModule.start(fallback);
        return;
      }

      if (continueAfterEndRef.current && !isStoppingRef.current && resolvedRef.current) {
        continueAfterEndRef.current = false;
        latestSpokenRef.current = "";
        hasFinalSegmentRef.current = false;
        listeningRef.current = true;
        setIsListening(true);
        speechModule.start(resolvedRef.current.primary);
        return;
      }

      if (!hasFinalSegmentRef.current && latestSpokenRef.current.trim()) {
        commitFinalText(latestSpokenRef.current);
      }

      continueAfterEndRef.current = false;
      pendingFallbackRef.current = null;
      isStoppingRef.current = false;
      listeningRef.current = false;
      setIsListening(false);
    });

    return () => {
      onStart.remove();
      onSpeechStart.remove();
      onResult.remove();
      onError.remove();
      onEnd.remove();
      clearSilenceTimer();
      clearRetentionTimer();
      pendingFallbackRef.current = null;
      if (listeningRef.current) {
        listeningRef.current = false;
        speechModule.abort();
      }
    };
  }, [armSilenceTimer, clearRetentionTimer, clearSilenceTimer, commitFinalText, continuous]);

  const stop = useCallback(() => {
    startAttemptRef.current += 1;
    pendingFallbackRef.current = null;
    continueAfterEndRef.current = false;
    clearSilenceTimer();
    if (!speechModule || !listeningRef.current) return;

    isStoppingRef.current = true;
    listeningRef.current = false;
    setIsListening(false);

    // Spec §6.3: retain partial transcript if native engine doesn't emit isFinal within 400ms.
    // Keep isStoppingRef.current = true until onEnd fires so teardown errors are ignored.
    clearRetentionTimer();
    retentionTimerRef.current = setTimeout(() => {
      retentionTimerRef.current = null;
      if (!hasFinalSegmentRef.current && latestSpokenRef.current.trim()) {
        commitFinalText(latestSpokenRef.current);
      }
      speechModule.abort();
    }, FINAL_RETENTION_TIMEOUT_MS);

    speechModule.stop();
  }, [clearRetentionTimer, clearSilenceTimer, commitFinalText]);

  const toggle = useCallback(
    async (currentText: string) => {
      if (listeningRef.current) {
        stop();
        return;
      }
      if (!speechModule?.isRecognitionAvailable()) {
        haptic.warning();
        Toast.show({ text: t(voiceErrorKey("unavailable")), variant: "error" });
        return;
      }

      const attemptId = ++startAttemptRef.current;
      try {
        const perm = await speechModule.requestPermissionsAsync();
        if (!perm.granted) {
          setPermissionDenied(true);
          haptic.warning();
          Toast.show({ text: t(voiceErrorKey("not-allowed")), variant: "error" });
          return;
        }
        setPermissionDenied(false);
        if (attemptId !== startAttemptRef.current) return;

        const systemTag = getLocales().at(0)?.languageTag;
        const resolved = await resolveSpeechOptions(speechModule, {
          lang: speechLocaleFor(language, systemTag),
          continuous,
          contextualStrings: contextualStringsRef.current,
        });
        if (attemptId !== startAttemptRef.current) return;

        resolvedRef.current = resolved;
        retriedFallbackRef.current = false;
        pendingFallbackRef.current = null;
        continueAfterEndRef.current = false;
        isStoppingRef.current = false;
        latestSpokenRef.current = "";
        latestRawAlternativesRef.current = [];
        hasFinalSegmentRef.current = false;
        hasAnySpeechRef.current = false;
        setAlternatives([]);
        prefixRef.current = currentText;
        listeningRef.current = true;
        setIsListening(true);
        haptic.selection();

        speechModule.start(resolved.primary);
      } catch (error) {
        clearSilenceTimer();
        clearRetentionTimer();
        listeningRef.current = false;
        setIsListening(false);
        logError(logLabel ?? "Voice input start error", error);
        Toast.show({ text: t(voiceErrorKey("unknown")), variant: "error" });
      }
    },
    [clearRetentionTimer, clearSilenceTimer, continuous, language, logLabel, stop, t],
  );

  const openAppSettings = useCallback(() => {
    void Linking.openSettings();
  }, []);

  const clearAlternatives = useCallback(() => {
    setAlternatives([]);
  }, []);

  return {
    isAvailable: speechModule?.isRecognitionAvailable() ?? false,
    isListening,
    elapsedSeconds,
    permissionDenied,
    alternatives,
    clearAlternatives,
    openAppSettings,
    stop,
    toggle,
  };
}
