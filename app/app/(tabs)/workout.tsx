import Animated from "react-native-reanimated";
import { useTabScreenBottomInset } from "@/components/tabs/constants";
import React, { memo, useCallback, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import type { LegendListRenderItemProps } from "@legendapp/list/react-native";
import { AnimatedLegendList } from "@legendapp/list/reanimated";
import { PlusIcon, TriangleAlertIcon } from "lucide-react-native";

import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import EmptyState, { GhostCard } from "@/components/ui/EmptyState";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Surface from "@/components/ui/Surface";
import Button from "@/components/ui/Button";
import AlertDialog from "@/components/ui/AlertDialog";
import useColors from "@/lib/ui/useColors";
import { radius, space } from "@/lib/ui/tokens";
import SafeArea from "@/components/ui/SafeArea";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import RoutineCard from "@/components/workout/session/RoutineCard";
import WorkoutHistoryCard from "@/components/workout/session/WorkoutHistoryCard";
import CreateRoutineModal from "@/components/workout/session/CreateRoutineModal";
import WorkoutPlanHeader from "@/components/workout/WorkoutPlanHeader";
import WorkoutEmpty from "@/components/workout/WorkoutEmpty";
import { WorkoutPlanHeaderSkeleton, WorkoutRoutinesSkeleton } from "@/components/workout/WorkoutPlanSkeleton";
import PlanGenerationErrorBanner from "@/components/plans/PlanGenerationErrorBanner";
import { usePlanGeneration } from "@/lib/plans/planGeneration";
import { useProfile } from "@/lib/db/hooks";
import { computeStepFloor } from "@/shared/planning";
import {
  DEFAULT_REST_SECONDS,
  type WorkoutRoutine,
  type WorkoutSession,
} from "@/lib/workout/sessionTypes";
import { listExiting, listLayout } from "@/lib/ui/motion";
import { getRecentWorkoutPainAlerts } from "@/lib/workout/voiceWorkoutStorage";
import usePlanRoutines from "@/lib/workout/usePlanRoutines";
import { isStepsOnly } from "@/shared/domain";

type RoutineTag = { label: string; tone: "accent" | "success" | "textSecondary" };

type TabKey = "routines" | "history";

type WorkoutListItem =
  | { kind: "routine"; routine: WorkoutRoutine; tag?: RoutineTag; fromPlan?: boolean }
  | { kind: "history"; session: WorkoutSession };

const keyExtractor = (item: WorkoutListItem) =>
  item.kind === "routine" ? `routine-${item.routine.id}` : `history-${item.session.id}`;
const getItemType = (item: WorkoutListItem) => item.kind;

const ItemSeparator = memo(function ItemSeparator() {
  return <View style={styles.itemGap} />;
});

const WorkoutRoutineRow = memo(function WorkoutRoutineRow({
  routine,
  tag,
  onStart,
  onDelete,
}: {
  routine: WorkoutRoutine;
  tag?: RoutineTag;
  onStart: (routine: WorkoutRoutine) => void;
  onDelete?: (id: string) => void;
}) {
  return (
    <Animated.View exiting={listExiting}>
      <RoutineCard routine={routine} tag={tag} onStart={onStart} onDelete={onDelete} />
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
  const bottomInset = useTabScreenBottomInset();
  const {
    activeSession,
    workoutHistory,
    routines,
    startWorkout,
    saveRoutine,
    deleteRoutine,
  } = useWorkoutSession();

  const [activeTab, setActiveTab] = useState<TabKey>("routines");
  const [isCreateRoutineVisible, setIsCreateRoutineVisible] = useState(false);
  const { color } = useColors();
  const profile = useProfile();
  const stepsOnly = profile.data ? isStepsOnly(profile.data) : false;
  const stepFloor = useMemo(() => computeStepFloor(profile.data), [profile.data]);
  const painAlerts = useMemo(() => getRecentWorkoutPainAlerts(workoutHistory, 2), [workoutHistory]);
  const { plan, routines: planRoutines, today: planDay } = usePlanRoutines();
  const router = useRouter();
  const hasPlan = (plan?.days.length ?? 0) > 0;
  // A plan being made shows as its skeleton, in place of the old one's days.
  const generation = usePlanGeneration("workout");
  const generating = generation.status === "running";

  // Starting a workout replaces the running one and drops its logged sets,
  // so a start while one is running waits for the user to confirm.
  const [pendingStart, setPendingStart] = useState<{ routine: WorkoutRoutine; title?: string } | null>(null);

  const requestStart = useCallback(
    (routine: WorkoutRoutine, title?: string) => {
      if (activeSession) setPendingStart({ routine, title });
      else startWorkout(routine, title);
    },
    [activeSession, startWorkout]
  );

  const handleStartRoutine = useCallback(
    (routine: WorkoutRoutine) => {
      requestStart(routine);
    },
    [requestStart]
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
          restTimerSeconds: e.restTimerSeconds || DEFAULT_REST_SECONDS,
        })),
      };
      requestStart(routineFromSession, session.title);
    },
    [requestStart]
  );

  const tabLabels = useMemo<Record<TabKey, string>>(
    () => ({
      routines: "Routines",
      history: "History",
    }),
    []
  );

  // 0d Diet+Steps mode: hide lifting splits when opted out.
  const showPlan = !stepsOnly;
  const tabKeys = useMemo<TabKey[]>(() => ["routines", "history"], []);
  const tabOptions = useMemo(() => tabKeys.map((k) => tabLabels[k]), [tabKeys, tabLabels]);
  const shownTab = activeTab;

  // Routines: the plan's days first, today's leading, the way the Diet tab
  // lists the meal plan's meals; then the ones the user saved.
  const listData = useMemo<WorkoutListItem[]>(() => {
    if (shownTab === "history") return workoutHistory.map((session) => ({ kind: "history", session }));
    const fromPlan: WorkoutListItem[] = showPlan && !generating
      ? planRoutines.map(({ routine, dayIndex }) => ({
          kind: "routine",
          routine,
          fromPlan: true,
          tag:
            dayIndex === planDay.index
              ? planDay.done
                ? { label: "Done today", tone: "success" }
                : { label: "Today", tone: "accent" }
              : { label: "Your plan", tone: "textSecondary" },
        }))
      : [];
    return [...fromPlan, ...routines.map((routine): WorkoutListItem => ({ kind: "routine", routine }))];
  }, [shownTab, workoutHistory, showPlan, generating, planRoutines, planDay.index, planDay.done, routines]);

  const headerBlock = useMemo(
    () => (
      <View style={styles.headerBlock}>
        {/* With a plan, its name is the screen's title, as on the Diet tab;
            without one the screen keeps its own "Workout" title. */}
        {showPlan && generating ? (
          <WorkoutPlanHeaderSkeleton />
        ) : showPlan && hasPlan ? (
          <WorkoutPlanHeader />
        ) : (
          <View style={styles.headerRow}>
            <Title variant="title1">Workout</Title>
          </View>
        )}

        {showPlan ? <PlanGenerationErrorBanner kind="workout" /> : null}

        {showPlan && !hasPlan && !generating ? (
          <WorkoutEmpty
            onGenerate={() => {
              router.push("/app/(workout)/generate");
            }}
          />
        ) : null}

        {stepsOnly ? (
          <Surface style={{ padding: space.md, gap: space.xs }}>
            <Text variant="headline">Diet and steps mode</Text>
            <Text variant="subhead" tone="textSecondary">
              {`Lifting is hidden while you focus on food and ${stepFloor.toLocaleString()} steps a day.`}
            </Text>
          </Surface>
        ) : painAlerts.length > 0 ? (
          <Surface style={[styles.painBanner, { backgroundColor: color("warning", 0.12) }]}>
            <View style={styles.painHeader}>
              <TriangleAlertIcon size={14} color={color("warning")} />
              <Text variant="caption" weight="600" color={color("warning")}>
                Recent pain & form notes
              </Text>
            </View>
            {painAlerts.map((alert) => (
              <Text key={alert.exerciseName} variant="caption" tone="textSecondary" numberOfLines={2}>
                • {alert.exerciseName}: {alert.note}
              </Text>
            ))}
          </Surface>
        ) : null}

        <SegmentedControl
          options={tabOptions}
          selectedOption={tabLabels[shownTab]}
          onChange={(label) => {
            const key = tabKeys.find((k) => tabLabels[k] === label);
            if (key) setActiveTab(key);
          }}
        />

        {shownTab === "routines" && listData.length > 0 ? (
          <Button
            size="sm"
            variant="ghost"
            onPress={() => {
              setIsCreateRoutineVisible(true);
            }}
            style={styles.newRoutineBtn}
          >
            <PlusIcon size={16} strokeWidth={2} color={color("accent")} />
            <Text variant="subhead" weight="600" color={color("accent")} numberOfLines={1}>
              New routine
            </Text>
          </Button>
        ) : null}

        {showPlan && generating && shownTab === "routines" ? <WorkoutRoutinesSkeleton /> : null}
      </View>
    ),
    [color, generating, hasPlan, stepsOnly, router, listData.length, painAlerts, showPlan, shownTab, stepFloor, tabKeys, tabLabels, tabOptions]
  );

  const emptyComponent = useMemo(
    () =>
      shownTab === "routines" && showPlan && generating ? null : shownTab === "routines" ? (
        // Flat on the screen, no card: the empty slot where a routine will go
        // is itself the "create" button.
        <EmptyState
          preview={
            <View style={styles.ghosts}>
              <GhostCard
                actionLabel="Create routine"
                onPress={() => {
                  setIsCreateRoutineVisible(true);
                }}
              />
              <GhostCard style={styles.ghostFaded} />
            </View>
          }
          title="No routines yet"
          message="Save the workouts you repeat and start them in one tap."
          style={styles.empty}
        />
      ) : (
        <EmptyState
            preview={
              <View style={styles.ghosts}>
                <GhostCard lines={3} />
                <GhostCard lines={3} style={styles.ghostFaded} />
              </View>
            }
            title="No workouts logged yet"
            message="Start a routine, or tap + to log your first session."
            // Workouts start from + or a routine; only the steps-only
            // profile (no routines to start) needs a way out here.
            actionLabel={stepsOnly ? "Browse routines" : undefined}
            actionVariant="secondary"
            onAction={
              stepsOnly
                ? () => {
                    setActiveTab("routines");
                  }
                : undefined
            }
            style={styles.empty}
          />
      ),
    [generating, stepsOnly, showPlan, shownTab]
  );

  const renderItem = useCallback(
    ({ item }: LegendListRenderItemProps<WorkoutListItem>) =>
      item.kind === "routine" ? (
        <WorkoutRoutineRow
          routine={item.routine}
          tag={item.tag}
          onStart={handleStartRoutine}
          // The plan's days change with the plan (regenerate, swap), not one by one.
          onDelete={item.fromPlan ? undefined : deleteRoutine}
        />
      ) : (
        <WorkoutHistoryRow session={item.session} onRepeat={handleRepeatSession} />
      ),
    [deleteRoutine, handleRepeatSession, handleStartRoutine]
  );

  return (
    <SafeArea testID="screen-tabs-workout" style={[styles.safeArea, { backgroundColor: color("bg") }]} edges={["top"]}>
      <AnimatedLegendList
        contentInsetAdjustmentBehavior="automatic"
        data={listData}
        keyExtractor={keyExtractor}
        getItemType={getItemType}
        itemLayoutAnimation={listLayout}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={headerBlock}
        ItemSeparatorComponent={ItemSeparator}
        renderItem={renderItem}
        // Rows keep the handlers they were drawn with; redraw them when the
        // handlers change, or Start/Repeat act on a stale running workout.
        extraData={renderItem}
        ListEmptyComponent={emptyComponent}
      />

      <AlertDialog
        open={pendingStart !== null}
        onOpenChange={(open) => {
          if (!open) setPendingStart(null);
        }}
        destructive
        title="Replace current workout?"
        description={
          activeSession?.title
            ? `"${activeSession.title}" is still running. Starting ${pendingStart?.title ?? pendingStart?.routine.title ?? "a new workout"} discards the sets you logged in it.`
            : `Your current workout is still running. Starting ${pendingStart?.title ?? pendingStart?.routine.title ?? "a new workout"} discards the sets you logged in it.`
        }
        confirmText="Start new"
        cancelText="Keep current"
        onConfirm={() => {
          if (pendingStart) startWorkout(pendingStart.routine, pendingStart.title);
          setPendingStart(null);
        }}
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
    paddingBottom: space["3xl"],
  },
  headerBlock: {
    gap: space.md,
    marginBottom: space.md,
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
  painBanner: {
    padding: space.md,
    gap: space.xs,
    borderRadius: radius.md,
  },
  painHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  newRoutineBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: space.xs,
    marginStart: -space.xs,
  },
  empty: {
    paddingHorizontal: 0,
    paddingTop: space.sm,
  },
  ghosts: {
    alignSelf: "stretch",
    gap: space.md,
    paddingTop: space.xs,
  },
  /** The second sketch fades out: "more of these", without drawing a list. */
  ghostFaded: {
    opacity: 0.45,
  },
});
