import React, { useCallback, useMemo, useState } from "react";
import { Modal, ScrollView, StyleSheet, TextInput as RNTextInput, View } from "react-native";
import { ArrowUpIcon, ChevronDownIcon, DumbbellIcon, MicIcon, PencilIcon, PlusIcon, SquareIcon, Trash2Icon } from "lucide-react-native";
import { PortalHost } from "@rn-primitives/portal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AlertDialog from "@/components/ui/AlertDialog";
import { hasLoggedSets, isSetLogged } from "@/lib/workout/sessionTypes";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import PressableScale from "@/components/ui/PressableScale";
import AnimatedNumber from "@/components/ui/AnimatedNumber";
import Text from "@/components/ui/Text";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { haptic } from "@/lib/ui/haptics";
import { radius, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import formatElapsed from "@/lib/workout/utils/formatElapsed";
import { kgToLbs, roundWeightInUnit } from "@/lib/units/conversions";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import ExerciseCard from "./ExerciseCard";
import ExercisePickerModal from "./ExercisePickerModal";
import RestTimerBar from "./RestTimerBar";
import Animated from "react-native-reanimated";
import { listEntering, listExiting, listLayout } from "@/lib/ui/motion";
import { useWorkoutVoiceInput } from "@/lib/workout/useWorkoutVoiceInput";
import { getVoiceExerciseAliases } from "@/lib/workout/voiceWorkoutStorage";
import { parseLiveSetShorthand } from "@/shared/planning";
import { Toast } from "@/components/ui/Toast";

/** Dialogs opened inside this native Modal must render into this host. */
const PORTAL = "workout-modal";

/** Hevy "Log Workout": header with Finish, live stats row, exercise blocks. */
export default function ActiveWorkoutModal() {
  const {
    activeSession,
    isWorkoutModalVisible,
    minimizeWorkout,
    finishWorkout,
    cancelWorkout,
    updateTitle,
    addExercise,
    logVoiceShorthandSet,
  } = useWorkoutSession();

  const unit = useWeightUnit();
  const isImperial = unit === "lbs";

  const [pickerVisible, setPickerVisible] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [shorthandText, setShorthandText] = useState("");
  const [whisperFeedback, setWhisperFeedback] = useState<string | null>(null);
  const { color } = useColors();
  const insets = useSafeAreaInsets();

  const activeEx =
    activeSession?.exercises.find((e) => e.sets.some((s) => !s.completed)) ??
    activeSession?.exercises[activeSession.exercises.length - 1];
  const activeLastWeightKg =
    activeEx?.sets.find((s) => s.weight > 0)?.weight ?? activeEx?.sets[0]?.previous?.weight;
  const activeLastWeightInUnit =
    activeLastWeightKg && activeLastWeightKg > 0
      ? isImperial
        ? Math.round(kgToLbs(activeLastWeightKg) * 10) / 10
        : activeLastWeightKg
      : undefined;

  const handleShorthandTranscript = useCallback(
    (spoken: string) => {
      const parsed = parseLiveSetShorthand(spoken, {
        preferredUnit: unit,
        activeExerciseName: activeEx?.exerciseName,
        activeLastWeightInUnit,
        exerciseAliases: getVoiceExerciseAliases(),
      });
      if (!parsed) {
        Toast.show({ text: "Couldn't catch weight & reps. Try e.g. \"25 10 8\".", variant: "error" });
        return;
      }
      const res = logVoiceShorthandSet(parsed);
      if (res) {
        haptic.success();
        setShorthandText("");
        const parts = [
          `Logged ${res.exerciseName}: ${res.weightDisplay} ${res.unit} × ${res.reps}`,
          `${res.restSeconds}s rest started`,
          ...(res.nextTargetText ? [res.nextTargetText] : []),
        ];
        setWhisperFeedback(parts.join(" · "));
      }
    },
    [activeEx?.exerciseName, activeLastWeightInUnit, logVoiceShorthandSet, unit],
  );

  const extraBiasingTerms = useMemo(
    () => (activeEx?.exerciseName ? [activeEx.exerciseName] : []),
    [activeEx?.exerciseName],
  );

  const shorthandVoice = useWorkoutVoiceInput(setShorthandText, {
    continuous: false,
    extraBiasingTerms,
    onFinalTranscript: handleShorthandTranscript,
  });

  if (!activeSession) return null;

  const timerFormatted = formatElapsed(activeSession.durationSeconds);

  // Live volume & completed sets
  let liveVolumeKg = 0;
  let liveCompletedSets = 0;
  for (const ex of activeSession.exercises) {
    for (const s of ex.sets) {
      if (!isSetLogged(s)) continue;
      liveCompletedSets++;
      liveVolumeKg += s.weight * s.reps;
    }
  }
  const liveVolume = roundWeightInUnit(liveVolumeKg, unit);

  const hasExercises = activeSession.exercises.length > 0;

  const finish = () => {
    haptic.success();
    finishWorkout();
  };

  const handleFinishPress = () => {
    if (!hasLoggedSets(activeSession)) {
      setConfirmFinish(true);
      return;
    }
    finish();
  };

  return (
    <Modal
      visible={isWorkoutModalVisible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={minimizeWorkout}
    >
      <View style={[styles.container, { backgroundColor: color("bg"), paddingTop: insets.top }]}>
        <View style={styles.header}>
          <PressableScale hitSlop={4}
            onPress={minimizeWorkout}
            accessibilityLabel="Minimize"
            style={[styles.headerBtn, { backgroundColor: color("fill") }]}
          >
            <ChevronDownIcon size={22} color={color("text")} />
          </PressableScale>

          <View style={styles.headerTitle}>
            {editingTitle ? (
              <RNTextInput
                style={[styles.titleInput, { color: color("text"), borderColor: color("border") }]}
                defaultValue={activeSession.title}
                autoFocus
                selectTextOnFocus
                onBlur={() => {
                  setEditingTitle(false);
                }}
                onSubmitEditing={(e) => {
                  updateTitle(e.nativeEvent.text || "Workout");
                  setEditingTitle(false);
                }}
              />
            ) : (
              <PressableScale
                style={styles.titleTouch}
                onPress={() => {
                  setEditingTitle(true);
                }}
                accessibilityLabel="Rename workout"
              >
                <Text variant="headline" numberOfLines={1} style={styles.flexShrink}>
                  {activeSession.title}
                </Text>
                <PencilIcon size={13} color={color("textTertiary")} style={styles.noShrink} />
              </PressableScale>
            )}
          </View>

          {/* Primary only once there is something to save: before that, Add exercise is the one action. */}
          <Button
            size="sm"
            variant={liveCompletedSets > 0 ? "primary" : "secondary"}
            onPress={handleFinishPress}
            style={styles.finishBtn}
            haptics={false}
          >
            Finish
          </Button>
        </View>

        <View style={[styles.stats, { borderColor: color("border") }]}>
          <View style={styles.stat}>
            <Text variant="caption" tone="textSecondary" numberOfLines={1}>
              Duration
            </Text>
            <Text variant="headline" numeric numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
              {timerFormatted}
            </Text>
          </View>
          <View style={styles.stat}>
            <Text variant="caption" tone="textSecondary" numberOfLines={1}>
              Volume
            </Text>
            <AnimatedNumber
              variant="headline"
              value={liveVolume}
              suffix={` ${unit}`}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            />
          </View>
          <View style={styles.stat}>
            <Text variant="caption" tone="textSecondary" numberOfLines={1}>
              Sets
            </Text>
            <AnimatedNumber variant="headline" value={liveCompletedSets} numberOfLines={1} />
          </View>
        </View>

        {/* Say or type a set ("incline, 25 kg, 10"): only useful once there is an exercise to log into. */}
        {hasExercises ? (
          <View style={[styles.shorthandBar, { borderColor: color("border") }]}>
            <View
              style={[
                styles.shorthandField,
                {
                  backgroundColor: color("fill"),
                  borderColor: shorthandVoice.isListening ? color("danger", 0.45) : "transparent",
                },
              ]}
            >
              <RNTextInput
                value={shorthandText}
                onChangeText={setShorthandText}
                onSubmitEditing={() => {
                  if (shorthandText.trim()) handleShorthandTranscript(shorthandText);
                }}
                returnKeyType="done"
                placeholder={
                  shorthandVoice.isListening
                    ? "Listening… speak your set"
                    : `Say or type: incline, 25 ${unit}, 10, RPE 8`
                }
                placeholderTextColor={
                  shorthandVoice.isListening ? color("danger") : color("textTertiary")
                }
                accessibilityLabel="Quick log set"
                style={[styles.shorthandInput, { color: color("text") }]}
              />

              {shorthandText.trim().length > 0 && !shorthandVoice.isListening ? (
                <PressableScale
                  feedback="selection"
                  hitSlop={7}
                  onPress={() => {
                    handleShorthandTranscript(shorthandText);
                  }}
                  style={[styles.shorthandActionBtn, { backgroundColor: color("accent") }]}
                  accessibilityRole="button"
                  accessibilityLabel="Log set"
                >
                  <ArrowUpIcon size={16} strokeWidth={2.5} color={color("onAccent")} />
                </PressableScale>
              ) : null}

              <PressableScale
                feedback="selection"
                hitSlop={7}
                onPress={() => {
                  void shorthandVoice.toggle("");
                }}
                style={[
                  styles.shorthandActionBtn,
                  {
                    backgroundColor: shorthandVoice.isListening
                      ? color("danger")
                      : color("surfaceRaised"),
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={shorthandVoice.isListening ? "Stop voice set" : "Voice set"}
                accessibilityState={{ selected: shorthandVoice.isListening }}
              >
                {shorthandVoice.isListening ? (
                  <SquareIcon size={13} color={color("onColor")} fill={color("onColor")} />
                ) : (
                  <MicIcon size={17} color={color("text")} />
                )}
              </PressableScale>
            </View>
          </View>
        ) : null}

        {whisperFeedback ? (
          <View style={[styles.whisperBanner, { backgroundColor: color("success", 0.14) }]}>
            <Text variant="caption" weight="600" color={color("success")}>
              {whisperFeedback}
            </Text>
          </View>
        ) : null}

        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(140, insets.bottom + 112) },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {activeSession.exercises.map((exercise) => (
            <Animated.View key={exercise.instanceId} entering={listEntering} exiting={listExiting} layout={listLayout}>
              <ExerciseCard exercise={exercise} />
            </Animated.View>
          ))}

          {activeSession.exercises.length === 0 ? (
            <EmptyState
              icon={DumbbellIcon}
              title="Get started"
              message="Add an exercise to start logging sets."
            />
          ) : null}

          {/* The one big action until there's an exercise; after that, logging sets is. */}
          <Button
            variant={hasExercises ? "secondary" : "primary"}
            icon={<PlusIcon size={20} color={hasExercises ? color("text") : color("onAccent")} />}
            onPress={() => {
              setPickerVisible(true);
            }}
          >
            Add exercise
          </Button>

          <Button
            variant="ghost"
            size="sm"
            icon={<Trash2Icon size={16} color={color("danger")} />}
            textProps={{ color: color("danger") }}
            onPress={() => {
              setConfirmDiscard(true);
            }}
          >
            Discard workout
          </Button>
        </ScrollView>

        <RestTimerBar />

        <ExercisePickerModal
          visible={pickerVisible}
          onClose={() => {
            setPickerVisible(false);
          }}
          onSelect={(ex) => {
            addExercise(ex);
          }}
        />

        <AlertDialog
          portalHost={PORTAL}
          open={confirmFinish}
          onOpenChange={setConfirmFinish}
          title="Nothing logged yet"
          description="Check off at least one set to save this workout. Finishing now discards it."
          destructive
          cancelText="Keep going"
          confirmText="Discard"
          onConfirm={() => {
            haptic.warning();
            cancelWorkout();
          }}
        />
        <AlertDialog
          portalHost={PORTAL}
          open={confirmDiscard}
          onOpenChange={setConfirmDiscard}
          destructive
          title="Discard workout?"
          description="All sets logged in this session will be lost."
          confirmText="Discard"
          onConfirm={() => {
            haptic.warning();
            cancelWorkout();
          }}
        />
        <PortalHost name={PORTAL} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    minWidth: 0,
  },
  titleTouch: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    flexShrink: 1,
    minWidth: 0,
  },
  flexShrink: {
    flexShrink: 1,
  },
  noShrink: {
    flexShrink: 0,
  },
  titleInput: {
    fontFamily: fontFamilyFor("text", 600),
    fontSize: typeScale.headline.fontSize,
    borderBottomWidth: 1,
    paddingVertical: 4,
    includeFontPadding: false,
  },
  finishBtn: {
    paddingHorizontal: space.lg,
    flexShrink: 0,
  },
  stats: {
    flexDirection: "row",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stat: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  scrollContent: {
    padding: space.lg,
    gap: space.md,
  },
  shorthandBar: {
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  shorthandField: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    minHeight: 42,
    borderRadius: radius.full,
    borderWidth: 1,
    paddingStart: space.lg,
    paddingEnd: space.xs,
    paddingVertical: 3,
  },
  shorthandInput: {
    flex: 1,
    minWidth: 0,
    height: 36,
    paddingVertical: 0,
    fontFamily: fontFamilyFor("text", 400),
    fontSize: typeScale.subhead.fontSize,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  shorthandActionBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  whisperBanner: {
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
  },
});
