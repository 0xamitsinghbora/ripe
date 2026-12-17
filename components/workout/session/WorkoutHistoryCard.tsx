import React, { memo, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { RotateCcwIcon, TrophyIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { roundWeightInUnit } from "@/lib/units/conversions";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import formatElapsed from "@/lib/workout/utils/formatElapsed";
import type { WorkoutSession } from "@/lib/workout/sessionTypes";

type Props = {
  session: WorkoutSession;
  onRepeat: (session: WorkoutSession) => void;
};

/** Hevy feed card: date, title, Duration/Volume/Sets, exercise lines, repeat. */
export default memo(function WorkoutHistoryCard({ session, onRepeat }: Props) {
  const { color } = useColors();
  const unit = useWeightUnit();
  const toUnit = (kg: number) => roundWeightInUnit(kg, unit);

  const when = useMemo(() => {
    const date = new Date(session.startTime);
    return `${date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · ${date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
  }, [session.startTime]);

  const exerciseLines = useMemo(
    () =>
      session.exercises.map((ex) => {
        let completedCount = 0;
        let bestWeight = 0;
        let bestReps = 0;
        for (const s of ex.sets) {
          if (!s.completed) continue;
          completedCount += 1;
          if (s.weight > bestWeight) {
            bestWeight = s.weight;
            bestReps = s.reps;
          }
        }
        return {
          name: ex.exerciseName,
          completedCount,
          bestWeight,
          bestReps,
        };
      }),
    [session.exercises]
  );

  const prCount = session.prs?.length ?? 0;

  return (
    <Surface style={styles.card}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="caption" tone="textSecondary">
            {when}
          </Text>
          <Text variant="headline" numberOfLines={2} ellipsizeMode="tail">
            {session.title}
          </Text>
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
        <View style={styles.flex}>
          <Text variant="overline" tone="textTertiary" numberOfLines={1}>
            Duration
          </Text>
          <Text variant="headline" numeric numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
            {formatElapsed(session.durationSeconds)}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="overline" tone="textTertiary" numberOfLines={1}>
            Volume
          </Text>
          <Text variant="headline" numeric numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
            {`${toUnit(session.volumeKg).toLocaleString()} ${unit}`}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="overline" tone="textTertiary" numberOfLines={1}>
            Sets
          </Text>
          <Text variant="headline" numeric numberOfLines={1}>
            {String(session.totalSets)}
          </Text>
        </View>
      </View>

      <View style={[styles.exercises, { borderColor: color("border") }]}>
        {exerciseLines.map((ex, idx) => (
          <View key={`hist-ex-${idx}`} style={styles.exRow}>
            <Text variant="subhead" style={styles.flex} numberOfLines={1} ellipsizeMode="tail">
              {ex.completedCount} × {ex.name}
            </Text>
            {ex.bestWeight > 0 ? (
              <Text variant="caption" tone="textSecondary" numeric numberOfLines={1} ellipsizeMode="tail" style={styles.exBest}>
                {toUnit(ex.bestWeight)} {unit} × {ex.bestReps}
              </Text>
            ) : null}
          </View>
        ))}
        {session.notes ? (
          <Text variant="caption" tone="textSecondary" numberOfLines={2}>
            “{session.notes}”
          </Text>
        ) : null}
      </View>

      <Button
        variant="secondary"
        size="sm"
        icon={<RotateCcwIcon size={15} color={color("text")} />}
        onPress={() => {
          onRepeat(session);
        }}
      >
        Repeat workout
      </Button>
    </Surface>
  );
});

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
    minWidth: 0,
  },
  pr: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
    flexShrink: 0,
  },
  stats: {
    flexDirection: "row",
    gap: space.md,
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
  exBest: {
    flexShrink: 1,
    maxWidth: "42%",
    textAlign: "right",
  },
});
