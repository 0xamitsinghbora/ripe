import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  TextInput as RNTextInput,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  CloudOffIcon,
  DumbbellIcon,
  MicIcon,
  RefreshCwIcon,
  SquareIcon,
  Trash2Icon,
} from "lucide-react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Button from "@/components/ui/Button";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import VoicePermissionBanner from "@/components/ui/VoicePermissionBanner";
import VoiceReviewWorkoutCard from "@/components/workout/voice/VoiceReviewWorkoutCard";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { parseVoiceWorkout } from "@/lib/api/client";
import { trackEvent } from "@/lib/analytics";
import { isOfflineError } from "@/lib/api/errors";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { dayKey } from "@/lib/mealPlan/planDay";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { haptic } from "@/lib/ui/haptics";
import { radius, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { useWorkoutVoiceInput } from "@/lib/workout/useWorkoutVoiceInput";
import formatElapsed from "@/lib/workout/utils/formatElapsed";
import {
  buildRecentExercisesContext,
  enqueueVoiceWorkout,
  getQueuedVoiceWorkouts,
  getVoiceExerciseAliases,
  removeQueuedVoiceWorkout,
  updateQueuedVoiceWorkout,
  type QueuedVoiceWorkout,
} from "@/lib/workout/voiceWorkoutStorage";
import type { VoiceWorkoutParseResponse } from "@/shared/api";
import { parseVoiceWorkoutTranscript } from "@/shared/planning";

const SAMPLE_PROMPTS = [
  "Did 3 sets of incline DB at 25 for 10, actually it was 12 reps not 10, left shoulder felt clicky on the last one.",
  "Squats 2 plates for 5 reps at RPE 8, then RDL 90kg for 8 reps, 3 sets.",
];

export default function VoiceWorkoutLogScreen() {
  const { color } = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const preferredUnit = useWeightUnit();
  const { workoutHistory, saveVoiceWorkoutSession } = useWorkoutSession();

  const [transcript, setTranscript] = useState("");
  const [isParsing, setIsParsing] = useState(false);
  const [offlineError, setOfflineError] = useState<string | null>(null);
  const [parsedWorkout, setParsedWorkout] = useState<VoiceWorkoutParseResponse | null>(null);
  const [queuedItems, setQueuedItems] = useState<QueuedVoiceWorkout[]>(() => getQueuedVoiceWorkouts());
  const [activeQueueId, setActiveQueueId] = useState<string | null>(null);

  const recentExerciseNames = useMemo(
    () => buildRecentExercisesContext(workoutHistory, 20).map((e) => e.name),
    [workoutHistory],
  );
  const voice = useWorkoutVoiceInput(setTranscript, {
    continuous: true,
    recentExerciseNames,
  });

  // Pulsing mic ring while recording
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (voice.isListening) {
      pulse.value = withRepeat(
        withSequence(withTiming(1.12, { duration: 700 }), withTiming(1, { duration: 700 })),
        -1,
        true,
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = 1;
    }
  }, [pulse, voice.isListening]);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const refreshQueue = useCallback(() => {
    setQueuedItems(getQueuedVoiceWorkouts());
  }, []);

  const parseLocal = useCallback(
    (clean: string, workoutDate: string) =>
      parseVoiceWorkoutTranscript({
        transcript: clean,
        preferred_unit: preferredUnit,
        workout_date: workoutDate,
        recent_exercises: buildRecentExercisesContext(workoutHistory),
        exercise_aliases: getVoiceExerciseAliases(),
      }),
    [preferredUnit, workoutHistory],
  );

  const runParse = useCallback(
    async (textToParse: string, queueId?: string) => {
      const clean = textToParse.trim();
      if (!clean || isParsing) return;

      voice.stop();
      setIsParsing(true);
      setOfflineError(null);

      const recentExercises = buildRecentExercisesContext(workoutHistory);
      const exerciseAliases = getVoiceExerciseAliases();
      const workoutDate = dayKey(new Date());

      try {
        const local = parseLocal(clean, workoutDate);
        const usedLocal = local.exercises.length > 0 && local.ambiguities.length === 0;
        const result = usedLocal
          ? local
          : await parseVoiceWorkout({
              transcript: clean,
              ...(voice.alternatives.length > 0 ? { alternatives: voice.alternatives } : {}),
              preferred_unit: preferredUnit,
              workout_date: workoutDate,
              recent_exercises: recentExercises,
              exercise_aliases: exerciseAliases,
            });
        if (queueId) {
          removeQueuedVoiceWorkout(queueId);
          refreshQueue();
          setActiveQueueId(null);
        }
        haptic.success();
        trackEvent("voice_workout_parsed", {
          method: usedLocal ? "deterministic" : "ai",
          exercise_count: result.exercises.length,
        });
        setParsedWorkout(result);
      } catch (err) {
        if (queueId) {
          updateQueuedVoiceWorkout(queueId, {
            status: "failed",
            lastError: err instanceof Error ? err.message : "Network error",
          });
          refreshQueue();
        }
        if (handleAuthRequiredError(err, "Sign in to parse complex workout logs with AI.")) {
          return;
        }
        if (isOfflineError(err)) {
          setOfflineError("You're offline. Parse locally right now or save to your offline queue.");
        } else {
          // Graceful fallback to deterministic offline parser on non-network error
          const fallback = parseLocal(clean, workoutDate);
          trackEvent("voice_workout_parsed", {
            method: "offline_fallback",
            exercise_count: fallback.exercises.length,
          });
          setParsedWorkout(fallback);
        }
      } finally {
        setIsParsing(false);
      }
    },
    [isParsing, parseLocal, preferredUnit, refreshQueue, voice, workoutHistory],
  );

  // Sets typed in the capture bar skip the recording: straight to the review.
  const { text: typed } = useLocalSearchParams<{ text?: string }>();
  const parsedTyped = useRef(false);
  useEffect(() => {
    if (!typed || parsedTyped.current) return;
    parsedTyped.current = true;
    setTranscript(typed);
    void runParse(typed);
  }, [typed, runParse]);

  const handleParseOfflineInstant = () => {
    const clean = transcript.trim();
    if (!clean) return;
    voice.stop();
    const fallback = parseLocal(clean, dayKey(new Date()));
    if (activeQueueId) {
      removeQueuedVoiceWorkout(activeQueueId);
      refreshQueue();
      setActiveQueueId(null);
    }
    haptic.selection();
    setOfflineError(null);
    trackEvent("voice_workout_parsed", {
      method: "offline_fallback",
      exercise_count: fallback.exercises.length,
    });
    setParsedWorkout(fallback);
  };

  const handleSaveToOfflineQueue = () => {
    const clean = transcript.trim();
    if (!clean) return;
    voice.stop();
    enqueueVoiceWorkout({
      transcript: clean,
      preferredUnit,
      workoutDate: dayKey(new Date()),
    });
    refreshQueue();
    setTranscript("");
    setOfflineError(null);
    haptic.success();
    Toast.show({ text: "Saved to offline queue", variant: "success" });
  };

  const handleSaveWorkout = () => {
    if (!parsedWorkout) return;
    haptic.success();
    saveVoiceWorkoutSession(parsedWorkout, { showCelebration: true });
    if (activeQueueId) {
      removeQueuedVoiceWorkout(activeQueueId);
      refreshQueue();
    }
    router.back();
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.flex, { backgroundColor: color("bg") }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + space["3xl"] },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {parsedWorkout ? (
          <VoiceReviewWorkoutCard
            workout={parsedWorkout}
            preferredUnit={preferredUnit}
            onChange={setParsedWorkout}
            onSave={handleSaveWorkout}
            onBackToTranscript={() => {
              setParsedWorkout(null);
            }}
          />
        ) : (
          <View style={styles.captureRoot}>
            {/* Pending Offline Queue */}
            {queuedItems.length > 0 ? (
              <Surface style={styles.queueCard}>
                <View style={styles.queueHeader}>
                  <CloudOffIcon size={16} color={color("warning")} />
                  <Text variant="subhead" weight="600">
                    {`${queuedItems.length} brain dump waiting offline`}
                  </Text>
                </View>
                {queuedItems.map((item) => (
                  <View key={item.id} style={[styles.queueRow, { backgroundColor: color("fill") }]}>
                    <Text variant="caption" numberOfLines={2} style={styles.flex}>
                      {item.transcript}
                    </Text>
                    <PressableScale
                      feedback="selection"
                      onPress={() => {
                        setTranscript(item.transcript);
                        setActiveQueueId(item.id);
                        void runParse(item.transcript, item.id);
                      }}
                      style={styles.queueActionBtn}
                    >
                      <RefreshCwIcon size={15} color={color("accent")} />
                    </PressableScale>
                    <PressableScale
                      feedback="light"
                      onPress={() => {
                        removeQueuedVoiceWorkout(item.id);
                        refreshQueue();
                      }}
                      style={styles.queueActionBtn}
                    >
                      <Trash2Icon size={15} color={color("textTertiary")} />
                    </PressableScale>
                  </View>
                ))}
              </Surface>
            ) : null}

            {/* Giant Thumb-Friendly One-Tap Record Hero */}
            <Surface style={styles.heroCard}>
              <Text variant="headline" style={styles.centerText}>
                {voice.isListening ? "Listening… speak naturally" : "Tap to record your workout"}
              </Text>
              <Text variant="caption" tone="textSecondary" style={styles.centerText}>
                {voice.isListening
                  ? "Include self-corrections or notes, then tap stop when done."
                  : `Say it like you would to a friend: exercises, weights in ${preferredUnit}, reps, anything that hurt.`}
              </Text>

              <View style={styles.micContainer}>
                <Animated.View
                  style={[
                    styles.micHalo,
                    pulseStyle,
                    {
                      backgroundColor: voice.isListening
                        ? color("danger", 0.16)
                        : color("accent", 0.14),
                    },
                  ]}
                >
                  <PressableScale
                    feedback="medium"
                    onPress={() => {
                      void voice.toggle(transcript);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={
                      voice.isListening ? "Stop recording" : "Tap to record workout"
                    }
                    style={[
                      styles.micButton,
                      {
                        backgroundColor: voice.isListening ? color("danger") : color("accent"),
                      },
                    ]}
                  >
                    {voice.isListening ? (
                      <SquareIcon size={32} color={color("onAccent")} fill={color("onAccent")} />
                    ) : (
                      <MicIcon size={36} color={color("onAccent")} />
                    )}
                  </PressableScale>
                </Animated.View>
                {voice.isListening ? (
                  <Text variant="headline" color={color("danger")} numeric>
                    {formatElapsed(voice.elapsedSeconds)}
                  </Text>
                ) : null}
              </View>
            </Surface>

            <VoicePermissionBanner
              visible={voice.permissionDenied}
              message="Microphone access is needed to log workouts and meals by voice."
              actionLabel="Open settings"
              onOpenSettings={voice.openAppSettings}
            />

            {/* Editable Transcript Box */}
            <Surface style={styles.transcriptCard}>
              <View style={styles.transcriptHeader}>
                <Text variant="subhead" weight="600">
                  Workout transcript
                </Text>
                {transcript.trim().length > 0 ? (
                  <PressableScale
                    feedback="light"
                    onPress={() => {
                      setTranscript("");
                      setOfflineError(null);
                      voice.clearAlternatives();
                    }}
                  >
                    <Text variant="caption" tone="textSecondary">
                      Clear
                    </Text>
                  </PressableScale>
                ) : null}
              </View>

              <RNTextInput
                value={transcript}
                onChangeText={(text) => {
                  setTranscript(text);
                  if (offlineError) setOfflineError(null);
                }}
                multiline
                placeholder="e.g. Did 3 sets of incline DB at 25 for 10, actually 12 reps, left shoulder felt clicky..."
                placeholderTextColor={color("textTertiary")}
                textAlignVertical="top"
                style={[
                  styles.transcriptInput,
                  { color: color("text"), backgroundColor: color("fill") },
                ]}
              />

              {/* Sample Chips when empty */}
              {transcript.trim().length === 0 ? (
                <View style={styles.samples}>
                  <Text variant="caption" tone="textTertiary">
                    Or tap an example:
                  </Text>
                  {SAMPLE_PROMPTS.map((sample, idx) => (
                    <PressableScale
                      key={`sample-${idx}`}
                      feedback="selection"
                      onPress={() => {
                        setTranscript(sample);
                      }}
                      style={[styles.sampleChip, { backgroundColor: color("fill") }]}
                    >
                      <Text variant="caption" tone="textSecondary">
                        “{sample}”
                      </Text>
                    </PressableScale>
                  ))}
                </View>
              ) : null}
            </Surface>

            {/* Offline Recovery Banner */}
            {offlineError ? (
              <Surface
                style={[
                  styles.offlineBanner,
                  { backgroundColor: color("warning", 0.12) },
                ]}
              >
                <Text variant="subhead" weight="600" color={color("warning")}>
                  {offlineError}
                </Text>
                <View style={styles.offlineActions}>
                  <Button size="sm" onPress={handleParseOfflineInstant} style={styles.flex}>
                    Parse offline now
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={handleSaveToOfflineQueue}
                    style={styles.flex}
                  >
                    Save to offline queue
                  </Button>
                </View>
              </Surface>
            ) : null}

            {/* Primary Parse Action */}
            <Button
              disabled={transcript.trim().length === 0 || isParsing}
              icon={
                isParsing ? (
                  <ActivityIndicator size="small" color={color("onAccent")} />
                ) : (
                  <DumbbellIcon size={18} color={color("onAccent")} />
                )
              }
              onPress={() => {
                void runParse(transcript, activeQueueId ?? undefined);
              }}
            >
              {isParsing ? "Parsing workout…" : "Parse workout"}
            </Button>

            {transcript.trim().length > 0 && !isParsing && !offlineError ? (
              <Button
                variant="secondary"
                icon={<CloudOffIcon size={16} color={color("text")} />}
                onPress={handleSaveToOfflineQueue}
              >
                Save to offline queue
              </Button>
            ) : null}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    minWidth: 0,
  },
  scroll: {
    padding: space.lg,
    paddingBottom: space["4xl"],
  },
  captureRoot: {
    gap: space.md,
  },
  queueCard: {
    gap: space.sm,
  },
  queueHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  queueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    padding: space.sm,
    borderRadius: radius.md,
  },
  queueActionBtn: {
    padding: space.xs,
  },
  heroCard: {
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space["2xl"],
  },
  centerText: {
    textAlign: "center",
  },
  micContainer: {
    alignItems: "center",
    gap: space.sm,
    marginTop: space.md,
  },
  micHalo: {
    width: 118,
    height: 118,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  micButton: {
    width: 88,
    height: 88,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  transcriptCard: {
    gap: space.sm,
  },
  transcriptHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  transcriptInput: {
    minHeight: 120,
    borderRadius: radius.md,
    padding: space.md,
    fontFamily: fontFamilyFor("text", 400),
    fontSize: typeScale.body.fontSize,
    lineHeight: typeScale.body.lineHeight,
    includeFontPadding: false,
  },
  samples: {
    gap: space.xs,
    paddingTop: space.xs,
  },
  sampleChip: {
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  offlineBanner: {
    gap: space.sm,
  },
  offlineActions: {
    flexDirection: "row",
    gap: space.sm,
  },
});
