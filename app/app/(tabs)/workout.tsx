import { useFocusEffect, useRouter } from "expo-router";
import { ChartNoAxesColumnIcon, DumbbellIcon, MicIcon, SlidersHorizontalIcon, TimerIcon, TriangleAlertIcon } from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import PlanGenerationErrorBanner from "@/components/plans/PlanGenerationErrorBanner";
import { useTabScreenBottomInset } from "@/components/tabs/constants";
import Chip from "@/components/ui/Chip";
import ListSection from "@/components/ui/ListSection";
import RoundButton from "@/components/ui/RoundButton";
import SafeArea from "@/components/ui/SafeArea";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TileRow from "@/components/ui/TileRow";
import Title from "@/components/ui/Title";
import CreateRoutineModal from "@/components/workout/session/CreateRoutineModal";
import useStartWorkout from "@/components/workout/session/useStartWorkout";
import SectionHead from "@/components/workout/train/SectionHead";
import SessionRow from "@/components/workout/train/SessionRow";
import TodayCard from "@/components/workout/train/TodayCard";
import WeekCard from "@/components/workout/train/WeekCard";
import WorkoutPlanMaking from "@/components/workout/train/WorkoutPlanMaking";
import WorkoutEmpty from "@/components/workout/WorkoutEmpty";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useCycleLog } from "@/lib/body/cycleStore";
import { useProfile } from "@/lib/db/hooks";
import { usePlanGeneration } from "@/lib/plans/planGeneration";
import { useVisitTime } from "@/lib/progress/useProgress";
import { gutter, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { periodDayOf } from "@/lib/workout/periodDay";
import useTrainWeek from "@/lib/workout/useTrainWeek";
import { STARTER_ROUTINE_ID } from "@/lib/workout/useStarterRoutine";
import { getQueuedVoiceWorkouts, getRecentWorkoutPainAlerts } from "@/lib/workout/voiceWorkoutStorage";
import { isStepsOnly } from "@/shared/domain";
import { computeStepFloor } from "@/shared/planning";
import { formatNumber } from "@/shared/math";

const RECENT = 2;

/** Train: today's workout first, then the week, the routines and what was done. */
export default function WorkoutScreen() {
  const router = useRouter();
  const bottomInset = useTabScreenBottomInset();
  const { color } = useColors();
  const now = useVisitTime();
  const { activeSession, workoutHistory, saveRoutine } = useWorkoutSession();
  const { start, dialog } = useStartWorkout();
  const [isCreating, setIsCreating] = useState(false);

  const data = useProfile().data;
  // Diet and steps mode hides the plan; saved routines stay.
  const stepsOnly = data ? isStepsOnly(data) : false;
  const isMaking = usePlanGeneration("workout").status === "running" && !stepsOnly;
  const week = useTrainWeek(now, stepsOnly);
  const period = periodDayOf(now, useCycleLog(), data);
  const painAlerts = useMemo(() => getRecentWorkoutPainAlerts(workoutHistory, 2), [workoutHistory]);

  // Workouts said offline wait here until they can be read.
  const [queued, setQueued] = useState(() => getQueuedVoiceWorkouts().length);
  useFocusEffect(
    useCallback(() => {
      setQueued(getQueuedVoiceWorkouts().length);
    }, []),
  );

  const openPreview = (id: string, lighter = false) => {
    router.push({ pathname: "/app/(workout)/preview", params: lighter ? { id, lighter: "1" } : { id } });
  };
  const openSetup = () => {
    router.push("/app/(workout)/generate");
  };
  const openStarter = () => {
    openPreview(STARTER_ROUTINE_ID);
  };
  const { today } = week;

  return (
    <SafeArea testID="screen-tabs-workout" edges={["top"]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.scroll, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.head}>
          <Title size="screen">Train</Title>
          {week.hasPlan || workoutHistory.length > 0 ? (
            <RoundButton
              icon={ChartNoAxesColumnIcon}
              label="Strength and body progress"
              onPress={() => {
                router.push("/app/(workout)/statistics/bodyweight");
              }}
            />
          ) : null}
        </View>

        {stepsOnly ? null : <PlanGenerationErrorBanner kind="workout" />}

        {stepsOnly ? (
          <Surface style={styles.note}>
            <Text variant="headline">Diet and steps mode</Text>
            <Text tone="textSecondary">
              {`Lifting is hidden while you focus on food and ${formatNumber(computeStepFloor(data))} steps a day.`}
            </Text>
          </Surface>
        ) : null}

        {isMaking ? (
          <WorkoutPlanMaking />
        ) : (
          <>
            {today ? (
              <TodayCard
                routine={today.routine}
                state={today.state}
                minutes={week.minutes}
                next={week.next}
                note={week.deloadNote}
                onOpen={() => {
                  openPreview(today.routine.id);
                }}
              />
            ) : stepsOnly ? null : (
              <WorkoutEmpty
                onBuild={openSetup}
                onLog={() => {
                  start({ title: "Quick workout" });
                }}
                onStarter={openStarter}
              />
            )}
            {today && today.state !== "done" && week.hasPlan && period && !activeSession ? (
              <Chip
                label="Lighter session today?"
                accessibilityRole="button"
                onPress={() => {
                  openPreview(today.routine.id, true);
                }}
                style={styles.chip}
              />
            ) : null}

            {painAlerts.length > 0 ? (
              <Surface style={styles.note}>
                <View style={styles.painHead}>
                  <TriangleAlertIcon size={16} color={color("warning")} />
                  <Text variant="callout" tone="warning">
                    You noted pain last time
                  </Text>
                </View>
                {painAlerts.map((alert) => (
                  <Text key={alert.exerciseName} variant="caption" tone="textSecondary">
                    {`${alert.exerciseName}: ${alert.note}`}
                  </Text>
                ))}
              </Surface>
            ) : null}

            {week.hasPlan || workoutHistory.length > 0 ? <WeekCard days={week.days} /> : null}

            {queued > 0 || week.hasPlan ? (
              <ListSection>
                {queued > 0 ? (
                  <TileRow
                    family="train"
                    icon={MicIcon}
                    title={queued === 1 ? "1 workout waiting" : `${queued} workouts waiting`}
                    subtitle="You said it offline. Tap to review and save."
                    onPress={() => {
                      router.push("/app/(workout)/voice-log");
                    }}
                  />
                ) : null}
                {week.hasPlan ? (
                  <TileRow
                    family="neutral"
                    icon={TimerIcon}
                    title="Short on time?"
                    subtitle="20 min, no equipment"
                    onPress={openStarter}
                  />
                ) : null}
              </ListSection>
            ) : null}

            <View style={styles.section}>
              <SectionHead
                title="Routines"
                action={{
                  label: "New",
                  accessibilityLabel: "New routine",
                  onPress: () => {
                    setIsCreating(true);
                  },
                }}
              />
              <ListSection>
                {week.routines.map(({ routine, detail }) => (
                  <TileRow
                    key={routine.id}
                    family="train"
                    icon={DumbbellIcon}
                    title={routine.title}
                    subtitle={detail}
                    onPress={() => {
                      openPreview(routine.id);
                    }}
                  />
                ))}
                {week.hasPlan ? (
                  <TileRow
                    family="neutral"
                    icon={SlidersHorizontalIcon}
                    title="Change my plan"
                    subtitle="Days, time, equipment, what to avoid"
                    onPress={openSetup}
                  />
                ) : week.routines.length === 0 ? (
                  <Text tone="textSecondary" style={styles.emptyRow}>
                    Save a workout you repeat, and start it in one tap.
                  </Text>
                ) : null}
                <TileRow
                  family="train"
                  icon={DumbbellIcon}
                  title="Check a shared workout"
                  subtitle="Paste a Short, Reel, or list to check, customize & save"
                  onPress={() => {
                    router.push("/app/(workout)/import");
                  }}
                />
              </ListSection>
            </View>

            {week.routines.some(({ routine }) => routine.sourcePlatform && routine.includeInSuggestions !== false) ? (
              <View style={styles.section}>
                <SectionHead title="Suggested from your saves" />
                <ListSection>
                  {week.routines
                    .filter(({ routine }) => Boolean(routine.sourcePlatform && routine.includeInSuggestions !== false))
                    .slice(0, 3)
                    .map(({ routine, detail }) => (
                      <TileRow
                        key={`sug-${routine.id}`}
                        family="train"
                        icon={DumbbellIcon}
                        title={routine.title}
                        subtitle={detail}
                        onPress={() => {
                          openPreview(routine.id);
                        }}
                      />
                    ))}
                </ListSection>
              </View>
            ) : null}

            {workoutHistory.length > 0 ? (
              <View style={styles.section}>
                <SectionHead
                  title="Recent"
                  action={{
                    label: "See all",
                    accessibilityLabel: "See all workouts",
                    onPress: () => {
                      router.push("/app/(workout)/history");
                    },
                  }}
                />
                <ListSection>
                  {workoutHistory.slice(0, RECENT).map((session) => (
                    <SessionRow key={session.id} session={session} history={workoutHistory} />
                  ))}
                </ListSection>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {dialog}
      <CreateRoutineModal
        visible={isCreating}
        onClose={() => {
          setIsCreating(false);
        }}
        onSave={saveRoutine}
      />
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingHorizontal: gutter, paddingTop: space.sm, gap: 14 },
  head: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  note: { gap: space.xs },
  painHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  chip: { alignSelf: "flex-start" },
  section: { gap: space.md, paddingTop: space.sm },
  emptyRow: { padding: space.lg },
});
