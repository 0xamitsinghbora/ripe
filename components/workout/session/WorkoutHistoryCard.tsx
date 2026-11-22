import React from "react";
import { StyleSheet, View } from "react-native";
import { RotateCcwIcon, TrophyIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import formatElapsed from "@/lib/workout/utils/formatElapsed";
import type { WorkoutSession } from "@/lib/workout/sessionTypes";
import { useTranslation } from "@/lib/i18n";

type Props = {
  session: WorkoutSession;
  onRepeat: (session: WorkoutSession) => void;
};

/** Hevy feed card: date, title, Duration/Volume/Sets, exercise lines, repeat. */
export default function WorkoutHistoryCard({ session, onRepeat }: Props) {
  const { t } = useTranslation();
  const profile = useProfile();
  const { color } = useColors();
  const isImperial =
    (profile.data?.measurementSystem ?? getUserLocaleInfo().measurementSystem) === "imperial";
  const unit = isImperial ? "lbs" : "kg";
  const toUnit = (kg: number) => Math.round(isImperial ? kg * 2.20462 : kg);

  const date = new Date(session.startTime);
  const when = `${date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · ${date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
  const prCount = session.prs?.length ?? 0;

  return (
    <Surface style={styles.card}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="caption" tone="textSecondary">
            {when}
          </Text>
          <Text variant="headline">{session.title}</Text>
        </View>
        {prCount > 0 ? (
          <View style={[styles.pr, { backgroundColor: color("warning", 0.14) }]}>
            <TrophyIcon size={13} color={color("warning")} />
            <Text variant="caption" tone="warning" numeric>
              {prCount} PR{prCount > 1 ? "s" : ""}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.stats}>
        {(
          [
            [t("session.duration"), formatElapsed(session.durationSeconds)],
            [t("session.volume"), `${toUnit(session.volumeKg).toLocaleString()} ${unit}`],
            [t("session.sets"), String(session.totalSets)],
          ] as const
        ).map(([label, value]) => (
          <View key={label} style={styles.flex}>
            <Text variant="caption" tone="textSecondary">
              {label}
            </Text>
            <Text variant="subhead" numeric style={styles.semibold}>
              {value}
            </Text>
          </View>
        ))}
      </View>

      <View style={[styles.exercises, { borderColor: color("border") }]}>
        {session.exercises.map((ex, idx) => {
          const done = ex.sets.filter((s) => s.completed);
          const best = [...done].sort((a, b) => b.weight - a.weight).at(0);
          return (
            <View key={`hist-ex-${idx}`} style={styles.exRow}>
              <Text variant="subhead" style={styles.flex} numberOfLines={1}>
                {done.length} × {ex.exerciseName}
              </Text>
              {best && best.weight > 0 ? (
                <Text variant="caption" tone="textSecondary" numeric>
                  {toUnit(best.weight)} {unit} × {best.reps}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>

      <Button
        variant="secondary"
        size="sm"
        onPress={() => {
          onRepeat(session);
        }}
      >
        <View style={styles.inline}>
          <RotateCcwIcon size={15} color={color("text")} />
          <Text variant="subhead" style={styles.semibold}>
            {t("workoutTab.repeatWorkout")}
          </Text>
        </View>
      </Button>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
  },
  flex: {
    flex: 1,
  },
  pr: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  stats: {
    flexDirection: "row",
  },
  semibold: {
    fontWeight: "600",
  },
  exercises: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: space.md,
    gap: space.sm,
  },
  exRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
});
