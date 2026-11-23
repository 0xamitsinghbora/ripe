import React, { useState } from "react";
import { Modal, ScrollView, StyleSheet, TextInput as RNTextInput, View } from "react-native";
import { ChevronDownIcon, DumbbellIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react-native";
import { PortalHost } from "@rn-primitives/portal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AlertDialog from "@/components/ui/AlertDialog";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import PressableScale from "@/components/ui/PressableScale";
import AnimatedNumber from "@/components/ui/AnimatedNumber";
import Text from "@/components/ui/Text";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import formatElapsed from "@/lib/workout/utils/formatElapsed";
import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import ExerciseCard from "./ExerciseCard";
import ExercisePickerModal from "./ExercisePickerModal";
import RestTimerBar from "./RestTimerBar";
import Animated from "react-native-reanimated";
import { listEntering, listExiting, listLayout } from "@/lib/ui/motion";
import { useTranslation } from "@/lib/i18n";

/** Dialogs opened inside this native Modal must render into this host. */
const PORTAL = "workout-modal";

/** Hevy "Log Workout": header with Finish, live stats row, exercise blocks. */
export default function ActiveWorkoutModal() {
  const { t } = useTranslation();
  const {
    activeSession,
    isWorkoutModalVisible,
    minimizeWorkout,
    finishWorkout,
    cancelWorkout,
    updateTitle,
    addExercise,
  } = useWorkoutSession();

  const profile = useProfile();
  const isImperial =
    (profile.data?.measurementSystem ?? getUserLocaleInfo().measurementSystem) === "imperial";
  const unit = isImperial ? "lbs" : "kg";

  const [pickerVisible, setPickerVisible] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const { color } = useColors();
  const insets = useSafeAreaInsets();

  if (!activeSession) return null;

  const timerFormatted = formatElapsed(activeSession.durationSeconds);

  // Live volume & completed sets
  let liveVolumeKg = 0;
  let liveCompletedSets = 0;
  for (const ex of activeSession.exercises) {
    for (const s of ex.sets) {
      if (s.completed && s.weight > 0 && s.reps > 0) {
        liveVolumeKg += s.weight * s.reps;
        liveCompletedSets++;
      }
    }
  }
  const liveVolume = Math.round(isImperial ? liveVolumeKg * 2.20462 : liveVolumeKg);

  const finish = () => {
    haptic.success();
    finishWorkout();
  };

  const handleFinishPress = () => {
    if (liveCompletedSets === 0) {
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
      <View style={[styles.container, { backgroundColor: color("surface"), paddingTop: insets.top }]}>
        <View style={styles.header}>
          <PressableScale hitSlop={4}
            onPress={minimizeWorkout}
            accessibilityLabel={t("session.minimize")}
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
                accessibilityLabel={t("session.rename")}
              >
                <Text variant="headline" numberOfLines={1} style={styles.flexShrink}>
                  {activeSession.title}
                </Text>
                <PencilIcon size={13} color={color("textTertiary")} />
              </PressableScale>
            )}
          </View>

          <Button size="sm" onPress={handleFinishPress} style={styles.finishBtn} haptics={false}>
            {t("common.finish")}
          </Button>
        </View>

        <View style={[styles.stats, { borderColor: color("border") }]}>
          <View style={styles.stat}>
            <Text variant="caption" tone="textSecondary">
              {t("session.duration")}
            </Text>
            <Text variant="headline" numeric>
              {timerFormatted}
            </Text>
          </View>
          <View style={styles.stat}>
            <Text variant="caption" tone="textSecondary">
              {t("session.volume")}
            </Text>
            <AnimatedNumber variant="headline" value={liveVolume} suffix={` ${unit}`} />
          </View>
          <View style={styles.stat}>
            <Text variant="caption" tone="textSecondary">
              {t("session.sets")}
            </Text>
            <AnimatedNumber variant="headline" value={liveCompletedSets} />
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {activeSession.exercises.map((exercise, idx) => (
            <Animated.View key={exercise.instanceId} entering={listEntering} exiting={listExiting} layout={listLayout}>
              <ExerciseCard exercise={exercise} index={idx} />
            </Animated.View>
          ))}

          {activeSession.exercises.length === 0 ? (
            <EmptyState
              icon={DumbbellIcon}
              title={t("session.getStarted")}
              message={t("session.getStartedMsg")}
            />
          ) : null}

          <Button
            onPress={() => {
              setPickerVisible(true);
            }}
          >
            <View style={styles.inline}>
              <PlusIcon size={20} color={color("onAccent")} />
              <Text variant="headline" tone="onAccent">
                {t("session.addExercise")}
              </Text>
            </View>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onPress={() => {
              setConfirmDiscard(true);
            }}
          >
            <View style={styles.inline}>
              <Trash2Icon size={16} color={color("danger")} />
              <Text variant="subhead" tone="danger" style={styles.semibold}>
                {t("session.discardWorkout")}
              </Text>
            </View>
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
          title={t("session.noSetsTitle")}
          description={t("session.noSetsMsg")}
          cancelText={t("session.keepGoing")}
          confirmText={t("common.finish")}
          onConfirm={finish}
        />
        <AlertDialog
          portalHost={PORTAL}
          open={confirmDiscard}
          onOpenChange={setConfirmDiscard}
          destructive
          title={t("session.discardTitle")}
          description={t("session.discardMsg")}
          confirmText={t("common.discard")}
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
  },
  titleTouch: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  flexShrink: {
    flexShrink: 1,
  },
  titleInput: {
    fontSize: 17,
    fontWeight: "600",
    borderBottomWidth: 1,
    paddingVertical: 2,
  },
  finishBtn: {
    paddingHorizontal: space.lg,
  },
  stats: {
    flexDirection: "row",
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stat: {
    flex: 1,
    gap: 2,
  },
  scrollContent: {
    padding: space.lg,
    paddingBottom: 140,
    gap: space.md,
  },
  emptyHint: {
    alignItems: "center",
    gap: space.xs,
    paddingVertical: space["2xl"],
  },
  center: {
    textAlign: "center",
  },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  semibold: {
    fontWeight: "600",
  },
});
