import React from "react";
import { Modal, ScrollView, StyleSheet, View } from "react-native";
import { TrophyIcon } from "lucide-react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import formatElapsed from "@/lib/workout/utils/formatElapsed";

/** Hevy-style summary: a black share card with total volume, then PRs and exercises. */
export default function WorkoutCompletedModal() {
  const { completedCelebration, setCompletedCelebration } = useWorkoutSession();
  const profile = useProfile();
  const { color } = useColors();
  const insets = useSafeAreaInsets();
  const isImperial =
    (profile.data?.measurementSystem ?? getUserLocaleInfo().measurementSystem) === "imperial";
  const unit = isImperial ? "lbs" : "kg";
  const toUnit = (kg: number) => Math.round(isImperial ? kg * 2.20462 : kg);

  if (!completedCelebration) return null;
  const session = completedCelebration;

  const handleClose = () => {
    setCompletedCelebration(null);
  };

  const onAccentMuted = color("onAccent", 0.65);

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={handleClose}>
      <View style={[styles.container, { backgroundColor: color("bg"), paddingTop: insets.top }]}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <Animated.View entering={FadeInDown.duration(300)} style={styles.intro}>
            <Text variant="caption" tone="textSecondary">
              WORKOUT COMPLETE
            </Text>
            <Text variant="title1">Nice work.</Text>
          </Animated.View>

          {/* Share card */}
          <Animated.View
            entering={ZoomIn.springify().damping(18)}
            style={[styles.card, { backgroundColor: color("accent") }]}
          >
            <Text variant="subhead" color={onAccentMuted}>
              {session.title}
            </Text>
            <View>
              <Text variant="headline" tone="onAccent">
                You lifted a total of
              </Text>
              <Text variant="display" tone="onAccent" numeric>
                {toUnit(session.volumeKg).toLocaleString()} {unit}
              </Text>
            </View>
            <View style={[styles.cardStats, { borderColor: color("onAccent", 0.15) }]}>
              {(
                [
                  ["Duration", formatElapsed(session.durationSeconds)],
                  ["Sets", String(session.totalSets)],
                  ["Reps", String(session.totalReps)],
                ] as const
              ).map(([label, value]) => (
                <View key={label} style={styles.cardStat}>
                  <Text variant="caption" color={onAccentMuted}>
                    {label}
                  </Text>
                  <Text variant="headline" tone="onAccent" numeric>
                    {value}
                  </Text>
                </View>
              ))}
            </View>
          </Animated.View>

          {session.prs && session.prs.length > 0 ? (
            <ListSection title={`New personal records · ${session.prs.length}`}>
              {session.prs.map((pr, idx) => (
                <ListRow
                  key={`pr-${idx}`}
                  icon={TrophyIcon}
                  title={pr.exerciseName}
                  subtitle={pr.previousValue ? `Previous ${pr.previousValue}` : undefined}
                  value={String(pr.value)}
                />
              ))}
            </ListSection>
          ) : null}

          <ListSection title={`Exercises · ${session.exercises.length}`}>
            {session.exercises.map((ex, idx) => {
              const done = ex.sets.filter((s) => s.completed);
              const best = done.reduce<(typeof done)[number] | undefined>(
                (b, s) => (!b || s.weight * s.reps > b.weight * b.reps ? s : b),
                undefined,
              );
              return (
                <ListRow
                  key={`ex-${idx}`}
                  title={ex.exerciseName}
                  subtitle={`${done.length} ${done.length === 1 ? "set" : "sets"}`}
                  value={best ? `${toUnit(best.weight)} ${unit} × ${best.reps}` : undefined}
                />
              );
            })}
          </ListSection>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + space.lg, backgroundColor: color("bg") }]}>
          <Button onPress={handleClose}>Done</Button>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    padding: space.lg,
    gap: space.xl,
    paddingBottom: space["3xl"],
  },
  intro: {
    gap: space.xs,
    paddingTop: space.lg,
  },
  card: {
    borderRadius: radius.lg,
    padding: space.xl,
    gap: space.xl,
  },
  cardStats: {
    flexDirection: "row",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: space.lg,
  },
  cardStat: {
    flex: 1,
    gap: 2,
  },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
  },
});
