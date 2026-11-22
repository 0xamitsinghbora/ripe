import React, { useState } from "react";
import {
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import {
  ActivityIcon,
  DumbbellIcon,
  PlayIcon,
  PlusIcon,
  SettingsIcon,
  SparklesIcon,
  TimerIcon,
  ChevronRightIcon,
  FolderIcon,
  HistoryIcon,
} from "lucide-react-native";

import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import getColor from "@/lib/ui/getColor";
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

  // Format active workout time
  const mins = activeSession ? Math.floor(activeSession.durationSeconds / 60) : 0;
  const secs = activeSession ? activeSession.durationSeconds % 60 : 0;
  const activeTimeStr = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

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

  return (
    <SafeArea style={styles.safeArea} edges={["top", "left", "right"]}>
      {/* Top Header */}
      <View style={styles.headerRow}>
        <Title size="24">{t("workout.title")}</Title>

        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => router.push("/app/(workout)/exercises")}
            accessibilityLabel="Exercise Library"
          >
            <DumbbellIcon size={20} color={getColor("foreground")} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => router.push("/app/(workout)/activity")}
            accessibilityLabel="Activity Log"
          >
            <ActivityIcon size={20} color={getColor("foreground")} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => router.push("/app/(workout)/settings")}
            accessibilityLabel="Settings"
          >
            <SettingsIcon size={20} color={getColor("foreground")} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Active Workout Banner (if workout in progress) */}
        {activeSession && (
          <TouchableOpacity style={styles.activeBanner} activeOpacity={0.9} onPress={resumeWorkout}>
            <View style={styles.activeBannerLeft}>
              <View style={styles.pulseDot} />
              <View>
                <Text size="12" weight="700" color={getColor("success")}>
                  WORKOUT IN PROGRESS
                </Text>
                <Text size="16" weight="700">
                  {activeSession.title}
                </Text>
                <Text size="12" color={getColor("mutedForeground")}>
                  {activeTimeStr} • {activeSession.exercises.length} exercises
                </Text>
              </View>
            </View>

            <View style={styles.resumePill}>
              <Text size="14" weight="700" color={getColor("onColor")}>
                Resume
              </Text>
              <ChevronRightIcon size={16} color={getColor("onColor")} />
            </View>
          </TouchableOpacity>
        )}

        {/* Quick Start Section */}
        <View style={styles.quickStartSection}>
          <Text size="12" weight="700" color={getColor("mutedForeground")} style={styles.sectionLabel}>
            QUICK START
          </Text>

          <TouchableOpacity style={styles.emptyWorkoutBtn} activeOpacity={0.85} onPress={handleStartEmpty}>
            <View style={styles.emptyWorkoutIconContainer}>
              <PlusIcon size={22} color={getColor("onAccent")} strokeWidth={2.5} />
            </View>
            <View style={styles.emptyWorkoutTextContainer}>
              <Text size="16" weight="700" color={getColor("onAccent")}>
                Start an Empty Workout
              </Text>
              <Text size="12" color={getColor("onAccent", 0.7)}>
                Log exercises on the fly without a routine
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Hevy Tabs: Routines | History | AI Plan */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === "routines" && styles.tabButtonActive]}
            onPress={() => setActiveTab("routines")}
          >
            <FolderIcon size={14} color={activeTab === "routines" ? getColor("onAccent") : getColor("mutedForeground")} />
            <Text
              size="14"
              weight={activeTab === "routines" ? "700" : "600"}
              color={activeTab === "routines" ? getColor("onAccent") : getColor("mutedForeground")}
            >
              Routines ({routines.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === "history" && styles.tabButtonActive]}
            onPress={() => setActiveTab("history")}
          >
            <HistoryIcon size={14} color={activeTab === "history" ? getColor("onAccent") : getColor("mutedForeground")} />
            <Text
              size="14"
              weight={activeTab === "history" ? "700" : "600"}
              color={activeTab === "history" ? getColor("onAccent") : getColor("mutedForeground")}
            >
              History ({workoutHistory.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === "ai_plan" && styles.tabButtonActive]}
            onPress={() => setActiveTab("ai_plan")}
          >
            <SparklesIcon size={14} color={activeTab === "ai_plan" ? getColor("onAccent") : getColor("mutedForeground")} />
            <Text
              size="14"
              weight={activeTab === "ai_plan" ? "700" : "600"}
              color={activeTab === "ai_plan" ? getColor("onAccent") : getColor("mutedForeground")}
            >
              AI Split
            </Text>
          </TouchableOpacity>
        </View>

        {/* Tab 1: Routines */}
        {activeTab === "routines" && (
          <View style={styles.tabContent}>
            <View style={styles.routinesActionRow}>
              <Text size="12" weight="700" color={getColor("mutedForeground")}>
                MY ROUTINES ({routines.length})
              </Text>
              <TouchableOpacity
                style={styles.newRoutinePill}
                onPress={() => setIsCreateRoutineVisible(true)}
              >
                <PlusIcon size={14} color={getColor("onAccent")} strokeWidth={2.5} />
                <Text size="12" weight="700" color={getColor("onAccent")}>
                  New Routine
                </Text>
              </TouchableOpacity>
            </View>

            {routines.map((routine) => (
              <RoutineCard
                key={routine.id}
                routine={routine}
                onStart={handleStartRoutine}
                onDelete={deleteRoutine}
              />
            ))}
          </View>
        )}

        {/* Tab 2: Workout History */}
        {activeTab === "history" && (
          <View style={styles.tabContent}>
            {workoutHistory.length > 0 ? (
              workoutHistory.map((session) => (
                <WorkoutHistoryCard
                  key={session.id}
                  session={session}
                  onRepeat={handleRepeatSession}
                />
              ))
            ) : (
              <View style={styles.emptyHistory}>
                <DumbbellIcon size={40} color={getColor("mutedForeground")} style={{ marginBottom: 12 }} />
                <Title size="16">No workouts logged yet</Title>
                <Text size="14" color={getColor("mutedForeground")} style={{ textAlign: "center", marginTop: 4 }}>
                  Start an empty workout or select a routine above to log your first session.
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Tab 3: AI Tailored Plan */}
        {activeTab === "ai_plan" && (
          <View style={styles.tabContent}>
            <WorkoutPlanCard onStartExerciseLog={handleStartEmpty} />
          </View>
        )}
      </ScrollView>

      {/* Create Custom Routine Modal */}
      <CreateRoutineModal
        visible={isCreateRoutineVisible}
        onClose={() => setIsCreateRoutineVisible(false)}
        onSave={saveRoutine}
      />
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: getColor("background"),
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: getColor("secondary"),
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  activeBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: getColor("base"),
    borderWidth: 1.5,
    borderColor: getColor("success"),
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
  },
  activeBannerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  pulseDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: getColor("success"),
  },
  resumePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: getColor("success"),
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  quickStartSection: {
    marginBottom: 16,
  },
  sectionLabel: {
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  emptyWorkoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: getColor("primary"),
    padding: 16,
    borderRadius: 16,
    shadowColor: getColor("black"),
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  emptyWorkoutIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: getColor("onAccent", 0.2),
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  emptyWorkoutTextContainer: {
    flex: 1,
  },
  tabsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
  },
  tabButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: getColor("secondary"),
  },
  tabButtonActive: {
    backgroundColor: getColor("primary"),
  },
  tabContent: {
    paddingBottom: 20,
  },
  routinesActionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  newRoutinePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: getColor("primary"),
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  emptyHistory: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
});
