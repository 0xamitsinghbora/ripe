import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import { useRouter } from "expo-router";
import {
  CloudOffIcon,
  MicIcon,
  RefreshCwIcon,
  SparklesIcon,
  SquareIcon,
  Trash2Icon,
} from "lucide-react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import Button from "@/components/ui/Button";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import VoicePermissionBanner from "@/components/ui/VoicePermissionBanner";
import VoiceReviewWorkoutCard from "@/components/workout/voice/VoiceReviewWorkoutCard";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { parseVoiceWorkout } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { useTranslation } from "@/lib/i18n";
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
  const { t } = useTranslation();
  const { color } = useColors();
  const router = useRouter();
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

  const runParse = useCallback(
    async (textToParse: string, queueId?: string) => {
      const clean = textToParse.trim();
      if (!clean || isParsing) return;

      voice.stop();
      setIsParsing(true);
      setOfflineError(null);

      const recentExercises = buildRecentExercisesContext(workoutHistory);
      const exerciseAliases = getVoiceExerciseAliases();
      const workoutDate = new Date().toISOString().slice(0, 10);

      try {
        const result = await parseVoiceWorkout({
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
        setParsedWorkout(result);
      } catch (err) {
        const isOffline =
          err instanceof ApiRequestError && (err.code === "offline" || err.code === "timeout");
        if (queueId) {
          updateQueuedVoiceWorkout(queueId, {
            status: "failed",
            lastError: err instanceof Error ? err.message : "Network error",
          });
          refreshQueue();
        }
        if (isOffline) {
          setOfflineError(t("voiceWorkout.offlineNotice"));
        } else {
          // Graceful fallback to deterministic offline parser on non-network error
          const fallback = parseVoiceWorkoutTranscript({
            transcript: clean,
            preferred_unit: preferredUnit,
            workout_date: workoutDate,
            recent_exercises: recentExercises,
            exercise_aliases: exerciseAliases,
          });
          setParsedWorkout(fallback);
        }
      } finally {
        setIsParsing(false);
      }
    },
    [isParsing, preferredUnit, refreshQueue, t, voice, workoutHistory],
  );

  const handleParseOfflineInstant = () => {
    const clean = transcript.trim();
    if (!clean) return;
    voice.stop();
    const fallback = parseVoiceWorkoutTranscript({
      transcript: clean,
      preferred_unit: preferredUnit,
      workout_date: new Date().toISOString().slice(0, 10),
      recent_exercises: buildRecentExercisesContext(workoutHistory),
      exercise_aliases: getVoiceExerciseAliases(),
    });
    if (activeQueueId) {
      removeQueuedVoiceWorkout(activeQueueId);
      refreshQueue();
      setActiveQueueId(null);
    }
    haptic.selection();
    setOfflineError(null);
    setParsedWorkout(fallback);
  };

  const handleSaveToOfflineQueue = () => {
    const clean = transcript.trim();
    if (!clean) return;
    voice.stop();
    enqueueVoiceWorkout({
      transcript: clean,
      preferredUnit,
      workoutDate: new Date().toISOString().slice(0, 10),
    });
    refreshQueue();
    setTranscript("");
    setOfflineError(null);
    haptic.success();
    Toast.show({ text: t("voiceWorkout.queuedToast"), variant: "success" });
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
        contentContainerStyle={styles.scroll}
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
                    {t("voiceWorkout.offlineQueueTitle", { count: queuedItems.length })}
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
                {voice.isListening ? t("voiceWorkout.listeningTitle") : t("voiceWorkout.captureTitle")}
              </Text>
              <Text variant="caption" tone="textSecondary" style={styles.centerText}>
                {voice.isListening
                  ? t("voiceWorkout.listeningHint")
                  : t("voiceWorkout.captureSubtitle", { unit: preferredUnit })}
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
                      voice.isListening ? t("voiceWorkout.stopRecording") : t("voiceWorkout.tapToRecord")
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
              message={t("voiceWorkout.permissionBanner")}
              actionLabel={t("voiceWorkout.openSettings")}
              onOpenSettings={voice.openAppSettings}
            />

            {/* Editable Transcript Box */}
            <Surface style={styles.transcriptCard}>
              <View style={styles.transcriptHeader}>
                <Text variant="subhead" weight="600">
                  {t("voiceWorkout.transcriptLabel")}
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
                      {t("voiceWorkout.clear")}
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
                placeholder={t("voiceWorkout.transcriptPlaceholder")}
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
                    {t("voiceWorkout.tryExample")}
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
                    {t("voiceWorkout.parseOfflineNow")}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={handleSaveToOfflineQueue}
                    style={styles.flex}
                  >
                    {t("voiceWorkout.queueForLater")}
                  </Button>
                </View>
              </Surface>
            ) : null}

            {/* Primary Parse Action */}
            <Button
              disabled={transcript.trim().length === 0 || isParsing}
              onPress={() => {
                void runParse(transcript, activeQueueId ?? undefined);
              }}
            >
              <View style={styles.inline}>
                {isParsing ? (
                  <ActivityIndicator size="small" color={color("onAccent")} />
                ) : (
                  <SparklesIcon size={18} color={color("onAccent")} />
                )}
                <Text variant="headline" tone="onAccent">
                  {isParsing ? t("voiceWorkout.parsing") : t("voiceWorkout.parseWorkout")}
                </Text>
              </View>
            </Button>

            {transcript.trim().length > 0 && !isParsing && !offlineError ? (
              <Button variant="secondary" onPress={handleSaveToOfflineQueue}>
                <View style={styles.inline}>
                  <CloudOffIcon size={16} color={color("text")} />
                  <Text variant="subhead" weight="600">
                    {t("voiceWorkout.queueForLater")}
                  </Text>
                </View>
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
    paddingBottom: space["3xl"],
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
    paddingVertical: space.xl,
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
    borderRadius: 59,
    alignItems: "center",
    justifyContent: "center",
  },
  micButton: {
    width: 88,
    height: 88,
    borderRadius: 44,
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
    ...typeScale.body,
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
  inline: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
});
