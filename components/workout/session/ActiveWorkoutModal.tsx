import React, { useState } from "react";
import {
  StyleSheet,
  View,
  ScrollView,
  TouchableOpacity,
  Modal,
  Alert,
  TextInput as RNTextInput,
} from "react-native";
import {
  ChevronDownIcon,
  CheckIcon,
  PlusIcon,
  TimerIcon,
  DumbbellIcon,
  FlameIcon,
  Trash2Icon,
  Edit2Icon,
} from "lucide-react-native";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import getColor from "@/lib/ui/getColor";
import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import ExerciseCard from "./ExerciseCard";
import ExercisePickerModal from "./ExercisePickerModal";
import RestTimerBar from "./RestTimerBar";
import type { CatalogExercise } from "@/lib/workout/workoutCatalog";

export default function ActiveWorkoutModal() {
  const {
    activeSession,
    isWorkoutModalVisible,
    minimizeWorkout,
    finishWorkout,
    cancelWorkout,
    updateTitle,
    updateNotes,
    addExercise,
  } = useWorkoutSession();

  const profile = useProfile();
  const isImperial =
    (profile.data?.measurementSystem ?? getUserLocaleInfo().measurementSystem) ===
    "imperial";
  const unit = isImperial ? "lbs" : "kg";

  const [pickerVisible, setPickerVisible] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);

  if (!activeSession) return null;

  // Format elapsed time ticker
  const hrs = Math.floor(activeSession.durationSeconds / 3600);
  const mins = Math.floor((activeSession.durationSeconds % 3600) / 60);
  const secs = activeSession.durationSeconds % 60;
  const timerFormatted =
    hrs > 0
      ? `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
      : `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  // Live total volume & sets
  let liveVolumeKg = 0;
  let liveCompletedSets = 0;
  let totalSetsCount = 0;

  for (const ex of activeSession.exercises) {
    for (const s of ex.sets) {
      totalSetsCount++;
      if (s.completed && s.weight > 0 && s.reps > 0) {
        liveVolumeKg += s.weight * s.reps;
        liveCompletedSets++;
      }
    }
  }

  const liveVolumeDisplay = isImperial
    ? Math.round(liveVolumeKg * 2.20462).toLocaleString()
    : Math.round(liveVolumeKg).toLocaleString();

  const handleFinishPress = () => {
    if (liveCompletedSets === 0) {
      Alert.alert(
        "No completed sets",
        "You haven't checked off any completed sets yet. Do you still want to finish this workout?",
        [
          { text: "Keep Going", style: "cancel" },
          { text: "Finish Anyway", style: "destructive", onPress: finishWorkout },
        ]
      );
      return;
    }
    finishWorkout();
  };

  const handleCancelPress = () => {
    Alert.alert(
      "Discard Workout?",
      "Are you sure you want to discard this workout? All logged sets for this session will be lost.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: cancelWorkout },
      ]
    );
  };

  return (
    <Modal
      visible={isWorkoutModalVisible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={minimizeWorkout}
    >
      <View style={styles.container}>
        {/* Top Header Bar */}
        <View style={styles.header}>
          <TouchableOpacity onPress={minimizeWorkout} style={styles.headerBtn} accessibilityLabel="Minimize">
            <ChevronDownIcon size={24} color={getColor("foreground")} />
          </TouchableOpacity>

          <View style={styles.headerTitleCenter}>
            {editingTitle ? (
              <RNTextInput
                style={styles.titleInput}
                defaultValue={activeSession.title}
                autoFocus
                onBlur={() => setEditingTitle(false)}
                onSubmitEditing={(e) => {
                  updateTitle(e.nativeEvent.text || "Workout");
                  setEditingTitle(false);
                }}
              />
            ) : (
              <TouchableOpacity
                style={styles.titleTouch}
                onPress={() => setEditingTitle(true)}
              >
                <Title size="18" numberOfLines={1}>
                  {activeSession.title}
                </Title>
                <Edit2Icon size={12} color={getColor("mutedForeground")} />
              </TouchableOpacity>
            )}
            <View style={styles.timerRow}>
              <TimerIcon size={13} color={getColor("success")} />
              <Text size="12" weight="700" color={getColor("success")}>
                {timerFormatted}
              </Text>
            </View>
          </View>

          <TouchableOpacity onPress={handleFinishPress} style={styles.finishBtn}>
            <CheckIcon size={16} color={getColor("onColor")} strokeWidth={2.5} />
            <Text size="14" weight="700" color={getColor("onColor")}>
              Finish
            </Text>
          </TouchableOpacity>
        </View>

        {/* Live Stats Bar */}
        <View style={styles.statsBar}>
          <View style={styles.statItem}>
            <Text size="10" color={getColor("mutedForeground")} weight="600">
              TIME
            </Text>
            <Text size="14" weight="700">
              {timerFormatted}
            </Text>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statItem}>
            <Text size="10" color={getColor("mutedForeground")} weight="600">
              VOLUME
            </Text>
            <Text size="14" weight="700">
              {liveVolumeDisplay} {unit}
            </Text>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statItem}>
            <Text size="10" color={getColor("mutedForeground")} weight="600">
              SETS
            </Text>
            <Text size="14" weight="700">
              {liveCompletedSets} / {totalSetsCount}
            </Text>
          </View>
        </View>

        {/* Exercises ScrollView */}
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {activeSession.exercises.map((exercise, idx) => (
            <ExerciseCard key={exercise.instanceId} exercise={exercise} index={idx} />
          ))}

          {/* Add Exercise Button */}
          <TouchableOpacity style={styles.addExerciseBtn} onPress={() => setPickerVisible(true)}>
            <PlusIcon size={20} color={getColor("onAccent")} />
            <Text size="16" weight="700" color={getColor("onAccent")}>
              Add Exercise
            </Text>
          </TouchableOpacity>

          {/* Discard Workout */}
          <TouchableOpacity style={styles.discardBtn} onPress={handleCancelPress}>
            <Trash2Icon size={16} color={getColor("danger")} />
            <Text size="14" weight="600" color={getColor("danger")}>
              Discard Workout
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Floating Rest Timer */}
        <RestTimerBar />

        {/* Exercise Picker Modal */}
        <ExercisePickerModal
          visible={pickerVisible}
          onClose={() => setPickerVisible(false)}
          onSelect={(ex) => addExercise(ex)}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: getColor("background"),
    paddingTop: 44,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderColor: getColor("secondary"),
  },
  headerBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: getColor("secondary"),
  },
  headerTitleCenter: {
    alignItems: "center",
    flex: 1,
    paddingHorizontal: 8,
  },
  titleTouch: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  titleInput: {
    fontSize: 16,
    fontWeight: "700",
    color: getColor("foreground"),
    borderBottomWidth: 1,
    borderColor: getColor("primary"),
    textAlign: "center",
    paddingVertical: 2,
  },
  timerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  finishBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: getColor("success"),
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  statsBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    backgroundColor: getColor("base"),
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: getColor("secondary"),
  },
  statItem: {
    alignItems: "center",
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: getColor("secondary"),
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 120,
  },
  addExerciseBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: getColor("primary"),
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 8,
    marginBottom: 20,
    shadowColor: getColor("black"),
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  discardBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    marginBottom: 20,
  },
});
