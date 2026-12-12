import Animated from "react-native-reanimated";
import React, { memo, useCallback, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { LegendListRenderItemProps } from "@legendapp/list/react-native";
import { AnimatedLegendList } from "@legendapp/list/reanimated";
import { useFocusEffect, useRouter } from "expo-router";
import { FolderIcon, HistoryIcon, MicIcon, PlusIcon, TriangleAlertIcon } from "lucide-react-native";

import Text from "@/components/ui/Text";
import EmptyState from "@/components/ui/EmptyState";
import PressableScale from "@/components/ui/PressableScale";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Surface from "@/components/ui/Surface";
import Button from "@/components/ui/Button";
import useColors from "@/lib/ui/useColors";
import { radius, space } from "@/lib/ui/tokens";
import SafeArea from "@/components/workout/ui/SafeArea";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import RoutineCard from "@/components/workout/session/RoutineCard";
import WorkoutHistoryCard from "@/components/workout/session/WorkoutHistoryCard";
import CreateRoutineModal from "@/components/workout/session/CreateRoutineModal";
import WorkoutPlanCard from "@/components/workout/WorkoutPlanCard";
import { useProfile } from "@/lib/db/hooks";
import { computeStepFloor } from "@/shared/planning";
import { useTranslation } from "@/lib/i18n";
import useSafetyGate from "@/lib/body/useSafetyGate";
import type { WorkoutRoutine, WorkoutSession } from "@/lib/workout/sessionTypes";
import { listExiting, listLayout } from "@/lib/ui/motion";
import {
  getQueuedVoiceWorkouts,
  getRecentWorkoutPainAlerts,
} from "@/lib/workout/voiceWorkoutStorage";

type TabKey = "routines" | "history" | "ai_plan";

type WorkoutListItem =
  | { kind: "routine"; routine: WorkoutRoutine }
  | { kind: "history"; session: WorkoutSession };

const keyExtractor = (item: WorkoutListItem) =>
  item.kind === "routine" ? `routine-${item.routine.id}` : `history-${item.session.id}`;
const getItemType = (item: WorkoutListItem) => item.kind;

const ItemSeparator = memo(function ItemSeparator() {
  return <View style={styles.itemGap} />;
});

const WorkoutRoutineRow = memo(function WorkoutRoutineRow({
  routine,
  onStart,
  onDelete,
}: {
  routine: WorkoutRoutine;
  onStart: (routine: WorkoutRoutine) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <Animated.View exiting={listExiting}>
      <RoutineCard routine={routine} onStart={onStart} onDelete={onDelete} />
    </Animated.View>
  );
});

const WorkoutHistoryRow = memo(function WorkoutHistoryRow({
  session,
  onRepeat,
}: {
  session: WorkoutSession;
  onRepeat: (session: WorkoutSession) => void;
}) {
  return (
    <Animated.View exiting={listExiting}>
      <WorkoutHistoryCard session={session} onRepeat={onRepeat} />
    </Animated.View>
  );
});

export default function WorkoutScreen() {
  const { t } = useTranslation();
  const {
    activeSession,
    workoutHistory,
    routines,
    startWorkout,
    resumeWorkout,
    saveRoutine,
    deleteRoutine,
  } = useWorkoutSession();

  const [activeTab, setActiveTab] = useState<TabKey>("routines");
  const [isCreateRoutineVisible, setIsCreateRoutineVisible] = useState(false);
  const { color } = useColors();
  const router = useRouter();
  const { hidesTargets } = useSafetyGate();
  const profile = useProfile();
  const isStepsOnly = profile.data?.dietStepsOnly === true || profile.data?.weeklyWorkouts === "0";
  const stepFloor = useMemo(() => computeStepFloor(profile.data), [profile.data]);
  const [queuedVoiceCount, setQueuedVoiceCount] = useState(() => getQueuedVoiceWorkouts().length);
  useFocusEffect(
    useCallback(() => {
      setQueuedVoiceCount(getQueuedVoiceWorkouts().length);
    }, [])
  );
  const painAlerts = useMemo(() => getRecentWorkoutPainAlerts(workoutHistory, 2), [workoutHistory]);

  const handleStartEmpty = useCallback(() => {
    startWorkout(undefined, t("workoutTab.quickWorkout"));
  }, [startWorkout, t]);

  const handleStartRoutine = useCallback(
    (routine: WorkoutRoutine) => {
      startWorkout(routine);
    },
    [startWorkout]
  );

  const handleRepeatSession = useCallback(
    (session: WorkoutSession) => {
      const routineFromSession: WorkoutRoutine = {
        id: `repeat-${session.id}`,
        title: session.title,
        exercises: session.exercises.map((e) => ({
          exerciseId: e.exerciseId,
          exerciseName: e.exerciseName,
          muscleGroup: e.muscleGroup,
          equipment: e.equipment,
          targetSets: e.sets.length,
          targetReps: "8-12",
          restTimerSeconds: e.restTimerSeconds || 90,
        })),
      };
      startWorkout(routineFromSession, session.title);
    },
    [startWorkout]
  );

  const tabLabels = useMemo<Record<TabKey, string>>(
    () => ({
      routines: t("workoutTab.routines"),
      history: t("workout.history"),
      ai_plan: t("workoutTab.aiSplit"),
    }),
    [t]
  );

  // Safety gates (ISS-021/022) & 0d Diet+Steps mode (ISS-092): hide lifting splits when opted out.
  const tabKeys = useMemo<TabKey[]>(
    () =>
      (["routines", "history", "ai_plan"] as const).filter(
        (k) => k !== "ai_plan" || (!hidesTargets && !isStepsOnly)
      ),
    [hidesTargets, isStepsOnly]
  );
  const tabOptions = useMemo(() => tabKeys.map((k) => tabLabels[k]), [tabKeys, tabLabels]);
  const shownTab = tabKeys.includes(activeTab) ? activeTab : "routines";

  const listData = useMemo<WorkoutListItem[]>(
    () =>
      shownTab === "routines"
        ? routines.map((routine) => ({ kind: "routine", routine }))
        : shownTab === "history"
          ? workoutHistory.map((session) => ({ kind: "history", session }))
          : [],
    [shownTab, routines, workoutHistory]
  );

  const headerBlock = useMemo(
    () => (
      <View style={[styles.headerBlock, shownTab === "routines" ? styles.headerBlockRoutines : styles.headerBlockOther]}>
        {/* Header */}
        <View style={styles.headerRow}>
          <Text variant="title1">{t("workout.title")}</Text>
        </View>

        {isStepsOnly ? (
          <Surface style={{ padding: space.md, gap: space.xs }}>
            <Text variant="headline">{t("workoutTab.stepsOnlyTitle")}</Text>
            <Text variant="subhead" tone="textSecondary">
              {t("workoutTab.stepsOnlyDesc", { steps: stepFloor.toLocaleString() })}
            </Text>
          </Surface>
        ) : (
          <View style={styles.section}>
            <Text variant="subhead" tone="textSecondary">
              {t("workoutTab.quickStart")}
            </Text>
            <PressableScale
              feedback="light"
              onPress={() => {
                router.push("/app/(workout)/voice-log");
              }}
              accessibilityRole="button"
              accessibilityLabel={t("voiceWorkout.brainDumpBtn")}
              style={[styles.voiceHeroBtn, { backgroundColor: color("accent") }]}
            >
              <View style={styles.voiceHeroIcon}>
                <MicIcon size={22} strokeWidth={2} color={color("onAccent")} />
              </View>
              <View style={styles.voiceHeroCopy}>
                <Text variant="headline" tone="onAccent">
                  {t("voiceWorkout.brainDumpBtn")}
                </Text>
                <Text variant="caption" color={color("onAccent", 0.8)} numberOfLines={2}>
                  {queuedVoiceCount > 0
                    ? t("voiceWorkout.queuedBadge", { count: queuedVoiceCount })
                    : t("voiceWorkout.brainDumpSub")}
                </Text>
              </View>
            </PressableScale>
            <PressableScale
              feedback="light"
              onPress={activeSession ? resumeWorkout : handleStartEmpty}
              style={[styles.emptyWorkoutBtn, { backgroundColor: color("surface") }]}
            >
              <PlusIcon size={22} strokeWidth={2} color={color("text")} />
              <Text variant="headline" numberOfLines={2} ellipsizeMode="tail" style={styles.emptyWorkoutText}>
                {activeSession ? t("addMenu.resumeWorkout") : t("workoutTab.startEmpty")}
              </Text>
            </PressableScale>
            {painAlerts.length > 0 ? (
              <Surface style={[styles.painBanner, { backgroundColor: color("warning", 0.12) }]}>
                <View style={styles.painHeader}>
                  <TriangleAlertIcon size={14} color={color("warning")} />
                  <Text variant="caption" weight="600" color={color("warning")}>
                    {t("voiceWorkout.recentPainNotes")}
                  </Text>
                </View>
                {painAlerts.map((alert) => (
                  <Text key={alert.exerciseName} variant="caption" tone="textSecondary" numberOfLines={2}>
                    • {alert.exerciseName}: {alert.note}
                  </Text>
                ))}
              </Surface>
            ) : null}
          </View>
        )}

        <SegmentedControl
          options={tabOptions}
          selectedOption={tabLabels[shownTab]}
          onChange={(label) => {
            const key = tabKeys.find((k) => tabLabels[k] === label);
            if (key) setActiveTab(key);
          }}
        />

        {shownTab === "routines" ? (
          <View style={styles.routinesActionRow}>
            <Text variant="title2">
              {t("workoutTab.routines")}{" "}
              <Text variant="title2" tone="textTertiary" numeric>
                {routines.length}
              </Text>
            </Text>
            <Button
              size="sm"
              variant="secondary"
              onPress={() => {
                setIsCreateRoutineVisible(true);
              }}
              style={styles.newRoutineBtn}
            >
              <PlusIcon size={16} strokeWidth={2} color={color("text")} />
              <Text variant="subhead" maxFontSizeMultiplier={1.15} numberOfLines={1} ellipsizeMode="tail" style={styles.newRoutineText}>
                {t("workoutTab.newRoutine")}
              </Text>
            </Button>
          </View>
        ) : null}
      </View>
    ),
    [activeSession, color, handleStartEmpty, isStepsOnly, painAlerts, queuedVoiceCount, resumeWorkout, router, routines.length, shownTab, stepFloor, t, tabKeys, tabLabels, tabOptions]
  );

  const emptyComponent = useMemo(
    () =>
      shownTab === "routines" ? (
        <Surface padding="none">
          <EmptyState
            icon={FolderIcon}
            title={t("workoutTab.noRoutines")}
            message={t("workoutTab.noRoutinesMsg")}
            actionLabel={t("workoutTab.createRoutine")}
            onAction={() => {
              setIsCreateRoutineVisible(true);
            }}
          />
        </Surface>
      ) : shownTab === "history" ? (
        <Surface padding="none">
          <EmptyState
            icon={HistoryIcon}
            title={t("workout.noWorkouts")}
            message={t("workoutTab.noHistoryMsg")}
            actionLabel={
              isStepsOnly
                ? t("workoutTab.viewRoutines")
                : activeSession
                  ? t("addMenu.resumeWorkout")
                  : t("workoutTab.startEmpty")
            }
            onAction={
              isStepsOnly
                ? () => {
                    setActiveTab("routines");
                  }
                : activeSession
                  ? resumeWorkout
                  : handleStartEmpty
            }
          />
        </Surface>
      ) : (
        <WorkoutPlanCard onStartExerciseLog={handleStartEmpty} />
      ),
    [activeSession, handleStartEmpty, isStepsOnly, resumeWorkout, shownTab, t]
  );

  const renderItem = useCallback(
    ({ item }: LegendListRenderItemProps<WorkoutListItem>) =>
      item.kind === "routine" ? (
        <WorkoutRoutineRow routine={item.routine} onStart={handleStartRoutine} onDelete={deleteRoutine} />
      ) : (
        <WorkoutHistoryRow session={item.session} onRepeat={handleRepeatSession} />
      ),
    [deleteRoutine, handleRepeatSession, handleStartRoutine]
  );

  return (
    <SafeArea style={[styles.safeArea, { backgroundColor: color("bg") }]} edges={["top", "left", "right"]}>
      <AnimatedLegendList
        contentInsetAdjustmentBehavior="automatic"
        data={listData}
        keyExtractor={keyExtractor}
        getItemType={getItemType}
        itemLayoutAnimation={listLayout}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={headerBlock}
        ItemSeparatorComponent={ItemSeparator}
        renderItem={renderItem}
        ListEmptyComponent={emptyComponent}
      />

      {/* Create Custom Routine Modal */}
      <CreateRoutineModal
        visible={isCreateRoutineVisible}
        onClose={() => { setIsCreateRoutineVisible(false); }}
        onSave={saveRoutine}
      />
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: space.lg,
    paddingBottom: space["2xl"],
  },
  headerBlock: {
    gap: space.xl,
  },
  headerBlockRoutines: {
    marginBottom: space.md,
  },
  headerBlockOther: {
    marginBottom: space.xl,
  },
  itemGap: {
    height: space.md,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: space.sm,
  },
  section: {
    gap: space.md,
  },
  emptyWorkoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 56,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
  },
  voiceHeroBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 68,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
  },
  voiceHeroIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  voiceHeroCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  painBanner: {
    padding: space.md,
    gap: 4,
    borderRadius: radius.md,
  },
  painHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  emptyWorkoutText: {
    flex: 1,
    minWidth: 0,
  },
  routinesActionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  newRoutineBtn: {
    paddingHorizontal: space.md,
    minWidth: 168,
  },
  newRoutineText: {
    flex: 1,
    minWidth: 0,
    fontWeight: "600",
    textAlign: "center",
  },
  semibold: {
    fontWeight: "600",
  },
});
