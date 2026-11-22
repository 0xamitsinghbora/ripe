import { FlatList, StyleSheet, View } from "react-native";

import ActivityLogItem from "@/components/workout/activity/ActivityLogItem";
import ExerciseDetailsHeader from "@/components/workout/exercises/details/ExerciseDetailsHeader";
import ScoreOverview from "@/components/workout/score/ScoreOverview";
import SafeArea from "@/components/workout/ui/SafeArea";
import Text from "@/components/workout/ui/Text";
import { useWorkoutContext } from "@/context/WorkoutContext";
import { lookup } from "@/lib/workout/utils/safeAccess";
import { useLocalSearchParams } from "expo-router";
import React, { useMemo } from "react";

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { workoutData } = useWorkoutContext();

  const exercise = lookup(workoutData.exercises, id);
  const logs = useMemo(() => {
    if (!exercise) return [];
    return workoutData.liftLogs
      .filter((log) => log.exercise.id === exercise.id)
      .sort((a, b) => b.date.getTime() - a.date.getTime())
      .map((log) => ({ ...log, type: "lift" as const }));
  }, [workoutData.liftLogs, exercise]);

  if (!exercise) return null;

  return (
    <SafeArea style={{ paddingHorizontal: 0 }} edges={["top", "left", "right"]}>
      <ExerciseDetailsHeader exercise={exercise} />

      <FlatList
        data={logs}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={() => (
          <View style={{ paddingHorizontal: 16 }}>
            <ScoreOverview exercise={exercise} />
            <Text style={styles.activityTitle}>Activity</Text>
          </View>
        )}
        renderItem={({ item }) => <ActivityLogItem log={item} showDate />}
        contentContainerStyle={{ paddingHorizontal: 0, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        overScrollMode="never"
      />
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  activityTitle: {
    fontSize: 24,
    fontWeight: 600,
    paddingBottom: 12,
  },
});
