import { CheckIcon, DumbbellIcon, MoonIcon, PlayIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import IconTile from "@/components/ui/IconTile";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import useLargeText from "@/lib/ui/useLargeText";
import { WEEKDAY_NAMES } from "@/lib/utils/weekdays";
import { setsLine } from "@/lib/workout/loads";
import type { WorkoutRoutine } from "@/lib/workout/sessionTypes";
import { lineWeight } from "@/lib/workout/workoutHighlight";

const SHOWN = 3;

type Props = {
  routine: WorkoutRoutine;
  state: "todo" | "done" | "rest";
  minutes: number;
  /** The session after this one, once today is done or a rest day. */
  next?: { title: string; weekday: number | undefined };
  /** Why the sets are fewer this week, when they are. */
  note?: string;
  onOpen: () => void;
};

/** TR-04: today's workout, with the one button that matters. */
export default function TodayCard({ routine, state, minutes, next, note, onOpen }: Props) {
  const { color } = useColors();
  const isLarge = useLargeText();
  const unit = useWeightUnit();
  const { activeSession, resumeWorkout, workoutHistory } = useWorkoutSession();
  const count = routine.exercises.length;
  const left = count - SHOWN;

  if (state !== "todo" && !activeSession) {
    const when = next?.weekday === undefined ? "" : ` on ${WEEKDAY_NAMES[next.weekday]}`;
    return (
      <Surface style={styles.card}>
        <View style={styles.top}>
          <View style={styles.text}>
            <Text variant="overline" tone="textSecondary">
              Today
            </Text>
            <Text variant="title2" weight="800" accessibilityRole="header">
              {state === "done" ? `${routine.title}, done` : "Rest day"}
            </Text>
            {next ? (
              <Text variant="callout" weight="500" tone="textSecondary">
                {`Next: ${next.title}${when}`}
              </Text>
            ) : null}
          </View>
          <IconTile
            family={state === "done" ? "train" : "neutral"}
            icon={state === "done" ? CheckIcon : MoonIcon}
            size={48}
          />
        </View>
        {state === "rest" ? (
          <Button variant="secondary" onPress={onOpen}>
            Train anyway
          </Button>
        ) : null}
      </Surface>
    );
  }

  return (
    <Surface style={styles.card}>
      <View style={styles.top}>
        <View style={styles.text}>
          <Text variant="overline" tone="textSecondary">
            {activeSession ? "Running now" : "Today"}
          </Text>
          <Text variant="title2" weight="800" accessibilityRole="header">
            {activeSession ? activeSession.title : routine.title}
          </Text>
          <Text variant="callout" weight="500" tone="textSecondary" numeric>
            {activeSession
              ? `${activeSession.exercises.length} ${activeSession.exercises.length === 1 ? "exercise" : "exercises"}`
              : `${count} ${count === 1 ? "exercise" : "exercises"} · about ${minutes} min`}
          </Text>
        </View>
        <IconTile family="train" icon={DumbbellIcon} size={48} />
      </View>
      {note && !activeSession ? (
        <Text variant="caption" tone="textSecondary">
          {note}
        </Text>
      ) : null}
      {activeSession ? null : (
        <View>
          {routine.exercises.slice(0, SHOWN).map((ex, i) => (
            <View key={`${ex.exerciseId}-${i}`} style={[styles.row, { borderTopColor: color("fill") }]}>
              <Text variant="callout" weight="600" numberOfLines={isLarge ? undefined : 1} style={styles.name}>
                {ex.exerciseName}
              </Text>
              <Text variant="caption" tone="textSecondary" numeric>
                {setsLine(ex.targetSets, ex.targetReps, lineWeight(ex, workoutHistory), unit)}
              </Text>
            </View>
          ))}
          {left > 0 ? (
            <Text variant="caption" tone="textSecondary">
              {`and ${left} more`}
            </Text>
          ) : null}
        </View>
      )}
      <Button
        size="lg"
        icon={<PlayIcon size={18} strokeWidth={2.2} color={color("onAccent")} />}
        onPress={activeSession ? resumeWorkout : onOpen}
      >
        {activeSession ? "Resume workout" : "Start workout"}
      </Button>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  top: { flexDirection: "row", gap: space.md },
  text: { flex: 1, minWidth: 0, gap: 2 },
  row: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.md, borderTopWidth: 1 },
  name: { flex: 1, minWidth: 0 },
});
