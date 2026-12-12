import ActivityLogItem from "@/components/workout/activity/ActivityLogItem";
import ExerciseRenameButton from "@/components/workout/exercises/details/ExerciseRenameButton";
import ScoreOverview from "@/components/workout/score/ScoreOverview";
import Text from "@/components/ui/Text";
import EmptyState from "@/components/ui/EmptyState";
import { HistoryIcon } from "lucide-react-native";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import { ScreenMain, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { useWorkoutContext } from "@/context/WorkoutContext";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { gutter, space } from "@/lib/ui/tokens";
import { lookup } from "@/lib/workout/utils/safeAccess";
import { useLocalSearchParams } from "expo-router";
import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useTranslation } from "@/lib/i18n";

export default function ExerciseDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { workoutData } = useWorkoutContext();
  const { scrollY, onScroll } = useScrollY();

  const exercise = lookup(workoutData.exercises, id);
  const logs = useMemo(() => {
    if (!exercise) return [];
    return workoutData.liftLogs
      .filter((log) => log.exercise.id === exercise.id)
      .sort((a, b) => b.date.getTime() - a.date.getTime())
      .map((log) => ({ ...log, type: "lift" as const }));
  }, [workoutData.liftLogs, exercise]);

  if (!exercise) return null;

  const sessions = new Set(logs.map((l) => l.date.toDateString())).size;

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title={exercise.name} />
        <ExerciseRenameButton exercise={exercise} />
      </ScreenHeader>

      <Animated.FlatList
        data={logs}
        keyExtractor={(item) => item.id}
        onScroll={onScroll}
        scrollEventThrottle={16}
        ListHeaderComponent={
          <View style={styles.header}>
            <ScreenMainTitle
              title={exercise.name}
              description={
                sessions === 0
                  ? t("exerciseDetail.notLogged")
                  : `${t("exerciseDetail.sessions", { count: sessions })} · ${t("session.setCount", { count: logs.length })}`
              }
            />
            <ScoreOverview exercise={exercise} />
            {logs.length > 0 && (
              <Text variant="title2" style={styles.sectionTitle}>
                {t("workout.history")}
              </Text>
            )}
          </View>
        }
        renderItem={({ item }) => <ActivityLogItem log={item} showDate />}
        ListEmptyComponent={
          <EmptyState
            icon={HistoryIcon}
            title={t("exerciseDetail.noHistory")}
            message={t("exerciseDetail.noHistoryMsg")}
          />
        }
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        overScrollMode="never"
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: gutter,
    gap: space.lg,
  },
  sectionTitle: {
    paddingTop: space.sm,
    paddingBottom: space.xs,
  },
  content: {
    paddingBottom: space["2xl"],
  },
});
