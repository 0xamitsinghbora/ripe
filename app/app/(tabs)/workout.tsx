import React, { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { ActivityIcon, DumbbellIcon, FolderIcon, HistoryIcon, PlusIcon, SettingsIcon } from "lucide-react-native";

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
import { useTranslation } from "@/lib/i18n";
import type { WorkoutRoutine, WorkoutSession } from "@/lib/workout/sessionTypes";

export default function WorkoutScreen() {
  const router = useRouter();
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

  const [activeTab, setActiveTab] = useState<"routines" | "history" | "ai_plan">("routines");
  const [isCreateRoutineVisible, setIsCreateRoutineVisible] = useState(false);
  const { color } = useColors();

  const handleStartEmpty = () => {
    startWorkout(undefined, "Quick Workout");
  };

  const handleStartRoutine = (routine: WorkoutRoutine) => {
    startWorkout(routine);
  };

  const handleRepeatSession = (session: WorkoutSession) => {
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
  };

  const TAB_LABELS = { routines: `Routines`, history: `History`, ai_plan: `AI split` } as const;
  const tabKeys = Object.keys(TAB_LABELS) as (keyof typeof TAB_LABELS)[];

  return (
    <SafeArea style={[styles.safeArea, { backgroundColor: color("bg") }]} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.headerRow}>
          <Text variant="title1">{t("workout.title")}</Text>
          <View style={styles.headerActions}>
            {(
              [
                [DumbbellIcon, "Exercise library", "/app/(workout)/exercises"],
                [ActivityIcon, "Activity", "/app/(workout)/activity"],
                [SettingsIcon, "Workout settings", "/app/(workout)/settings"],
              ] as const
            ).map(([Icon, label, href]) => (
              <PressableScale
                key={href}
                accessibilityLabel={label}
                onPress={() => {
                  router.push(href);
                }}
                style={[styles.headerIconBtn, { backgroundColor: color("surface") }]}
              >
                <Icon size={20} strokeWidth={1.75} color={color("text")} />
              </PressableScale>
            ))}
          </View>
        </View>

        {/* Quick start (Hevy) */}
        <View style={styles.section}>
          <Text variant="subhead" tone="textSecondary">
            Quick start
          </Text>
          <PressableScale
            feedback="light"
            onPress={activeSession ? resumeWorkout : handleStartEmpty}
            style={[styles.emptyWorkoutBtn, { backgroundColor: color("surface") }]}
          >
            <PlusIcon size={22} strokeWidth={2} color={color("text")} />
            <Text variant="headline">{activeSession ? "Resume workout" : "Start empty workout"}</Text>
          </PressableScale>
        </View>

        <SegmentedControl
          options={tabKeys.map((k) => TAB_LABELS[k])}
          selectedOption={TAB_LABELS[activeTab]}
          onChange={(label) => {
            const key = tabKeys.find((k) => TAB_LABELS[k] === label);
            if (key) setActiveTab(key);
          }}
        />

        {/* Routines */}
        {activeTab === "routines" && (
          <View style={styles.section}>
            <View style={styles.routinesActionRow}>
              <Text variant="title2">
                Routines{" "}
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
                <View style={styles.inline}>
                  <PlusIcon size={16} strokeWidth={2} color={color("text")} />
                  <Text variant="subhead" style={styles.semibold}>
                    New routine
                  </Text>
                </View>
              </Button>
            </View>

            {routines.length === 0 ? (
              <Surface padding="none">
                <EmptyState
                  icon={FolderIcon}
                  title="No routines yet"
                  message="Save the workouts you repeat and start them in one tap."
                  actionLabel="Create routine"
                  onAction={() => {
                    setIsCreateRoutineVisible(true);
                  }}
                />
              </Surface>
            ) : (
              routines.map((routine) => (
                <RoutineCard key={routine.id} routine={routine} onStart={handleStartRoutine} onDelete={deleteRoutine} />
              ))
            )}
          </View>
        )}

        {/* History */}
        {activeTab === "history" && (
          <View style={styles.section}>
            {workoutHistory.length > 0 ? (
              workoutHistory.map((session) => (
                <WorkoutHistoryCard key={session.id} session={session} onRepeat={handleRepeatSession} />
              ))
            ) : (
              <Surface padding="none">
                <EmptyState
                  icon={HistoryIcon}
                  title="No workouts logged yet"
                  message="Start an empty workout or a routine to log your first session."
                />
              </Surface>
            )}
          </View>
        )}

        {/* AI plan */}
        {activeTab === "ai_plan" && (
          <View style={styles.section}>
            <WorkoutPlanCard onStartExerciseLog={handleStartEmpty} />
          </View>
        )}
      </ScrollView>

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
    gap: space.xl,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: space.sm,
  },
  headerActions: {
    flexDirection: "row",
    gap: space.sm,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  section: {
    gap: space.md,
  },
  emptyWorkoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    height: 56,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
  },
  routinesActionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  newRoutineBtn: {
    paddingHorizontal: space.lg,
  },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  semibold: {
    fontWeight: "600",
  },
});
