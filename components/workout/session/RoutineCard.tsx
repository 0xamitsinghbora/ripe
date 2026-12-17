import React, { memo, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { CheckIcon, PlayIcon, Trash2Icon } from "lucide-react-native";
import AlertDialog from "@/components/ui/AlertDialog";
import Button from "@/components/ui/Button";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { WorkoutRoutine } from "@/lib/workout/sessionTypes";

type Props = {
  routine: WorkoutRoutine;
  onStart: (routine: WorkoutRoutine) => void;
  onDelete?: (id: string) => void;
  /** A short label over the title: a plan routine's "Today" or "Plan". */
  tag?: { label: string; tone: "accent" | "success" | "textSecondary" };
};

/** Hevy routine card: title, exercise list in grey, full-width start button. */
export default memo(function RoutineCard({ routine, onStart, onDelete, tag }: Props) {
  const { color } = useColors();
  const summary = useMemo(
    () => routine.exercises.map((e) => e.exerciseName).join(", "),
    [routine.exercises]
  );

  return (
    <Surface style={styles.card}>
      {tag ? (
        <View style={styles.tagRow}>
          {tag.tone === "success" ? <CheckIcon size={13} strokeWidth={2.5} color={color("success")} /> : null}
          <Text variant="overline" tone={tag.tone}>
            {tag.label}
          </Text>
        </View>
      ) : null}
      <View style={styles.topRow}>
        {routine.color ? <View style={[styles.dot, { backgroundColor: routine.color }]} /> : null}
        <Text variant="headline" style={styles.title} numberOfLines={2} ellipsizeMode="tail">
          {routine.title}
        </Text>
        {onDelete ? (
          <AlertDialog
            trigger={
              <PressableScale accessibilityLabel={`Delete ${routine.title}`} style={styles.iconBtn} hitSlop={8}>
                <Trash2Icon size={18} color={color("textTertiary")} />
              </PressableScale>
            }
            destructive
            title="Delete routine?"
            description={`"${routine.title}" will be removed. Your past workouts stay in history.`}
            onConfirm={() => {
              onDelete(routine.id);
            }}
          />
        ) : null}
      </View>

      <Text variant="subhead" tone="textSecondary" numberOfLines={2} ellipsizeMode="tail">
        {summary || "No exercises yet"}
      </Text>

      {/* Secondary: a list of routines shouldn't be a stack of orange slabs. The
          accent stays on the play glyph, so "start" still reads first. */}
      <Button
        size="sm"
        variant="secondary"
        onPress={() => {
          onStart(routine);
        }}
        style={styles.start}
      >
        <View style={styles.startInner}>
          <PlayIcon size={14} color={color("accent")} fill={color("accent")} />
          <Text variant="subhead" style={styles.startText} numberOfLines={1} ellipsizeMode="tail">
            Start routine
          </Text>
        </View>
      </Button>
    </Surface>
  );
});

const styles = StyleSheet.create({
  card: {
    gap: space.sm,
  },
  tagRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    marginBottom: -space.xs,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: radius.full,
  },
  title: {
    flex: 1,
    minWidth: 0,
  },
  iconBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  start: {
    marginTop: space.sm,
  },
  startInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  startText: {
    fontWeight: "600",
  },
});
