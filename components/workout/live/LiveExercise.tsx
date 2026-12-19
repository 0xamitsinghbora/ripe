import { ArrowLeftRightIcon, ChevronDownIcon, EllipsisIcon, PlayIcon, PlusIcon, TriangleAlertIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { setsLine } from "@/lib/workout/loads";
import { setText } from "@/lib/workout/sessionLog";
import { SET_TYPE_LABELS, type WorkoutSessionExercise, type WorkoutSet } from "@/lib/workout/sessionTypes";
import { getLatestExerciseNote } from "@/lib/workout/voiceWorkoutStorage";
import CurrentSet from "./CurrentSet";
import DoneSetRow from "./DoneSetRow";

type Props = {
  exercise: WorkoutSessionExercise;
  number: number;
  count: number;
  next: WorkoutSessionExercise | undefined;
  withWeight: boolean;
  onShowAll: () => void;
  onHowTo: () => void;
  onSwap: () => void;
  onMore: () => void;
  onNext: () => void;
  onFinish: () => void;
  /** After a set is logged; `isLast` when it was this exercise's last. */
  onSetDone: (isLast: boolean) => void;
};

const setLabel = (set: WorkoutSet, index: number) =>
  set.type === "normal" ? `Set ${index + 1}` : SET_TYPE_LABELS[set.type].label;

/** One exercise of the running workout: what's done, the set to do, and what's next. */
export default function LiveExercise(props: Props) {
  const { exercise, number, count, next, withWeight, onShowAll, onHowTo, onSwap, onMore, onNext, onFinish, onSetDone } = props;
  const { color } = useColors();
  const unit = useWeightUnit();
  const { workoutHistory, toggleSetCompleted, updateSet, addSet } = useWorkoutSession();
  const note = getLatestExerciseNote(workoutHistory, exercise.exerciseName)?.note;
  const open = exercise.sets.findIndex((s) => !s.completed);

  return (
    <View style={styles.wrap}>
      <View>
        <PressableScale
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={`Exercise ${number} of ${count}. Show all exercises`}
          onPress={onShowAll}
          style={styles.place}
        >
          <Text variant="caption" weight="500" tone="textSecondary" numeric>
            {`Exercise ${number} of ${count}`}
          </Text>
          <ChevronDownIcon size={14} strokeWidth={2.2} color={color("textSecondary")} />
        </PressableScale>
        <Text variant="title1" weight="800" accessibilityRole="header">
          {exercise.exerciseName}
        </Text>
      </View>

      <View style={styles.chips}>
        <Chip
          label="How to"
          icon={<PlayIcon size={14} color={color("text")} />}
          accessibilityRole="button"
          accessibilityLabel="How to do it"
          onPress={onHowTo}
        />
        <Chip
          label="Swap"
          icon={<ArrowLeftRightIcon size={14} color={color("text")} />}
          accessibilityRole="button"
          accessibilityLabel="Swap this exercise"
          onPress={onSwap}
        />
        <Chip
          label="More"
          icon={<EllipsisIcon size={14} color={color("text")} />}
          accessibilityRole="button"
          accessibilityLabel="More for this exercise"
          onPress={onMore}
        />
      </View>

      {note ? (
        <View style={styles.note}>
          <TriangleAlertIcon size={16} color={color("warning")} />
          <Text variant="caption" tone="warning" style={styles.flex}>
            {`You noted last time: ${note}`}
          </Text>
        </View>
      ) : null}

      <Surface padding="none">
        {exercise.sets.map((set, i) => {
          if (i !== open && !set.completed) return null;
          return (
            <View key={set.id} style={i > 0 && [styles.line, { borderTopColor: color("border") }]}>
              {set.completed ? (
                <DoneSetRow
                  label={setLabel(set, i)}
                  text={setText(set, exercise, unit)}
                  onUndo={() => {
                    haptic.light();
                    toggleSetCompleted(exercise.instanceId, set.id);
                  }}
                />
              ) : (
                <CurrentSet
                  exercise={exercise}
                  set={set}
                  label={setLabel(set, i)}
                  withWeight={withWeight}
                  onDone={(reps) => {
                    if (reps !== undefined) updateSet(exercise.instanceId, set.id, { reps });
                    toggleSetCompleted(exercise.instanceId, set.id);
                    onSetDone(exercise.sets.filter((s) => !s.completed).length === 1);
                  }}
                />
              )}
            </View>
          );
        })}
        {open < 0 ? (
          <View style={[styles.allDone, styles.line, { borderTopColor: color("border") }]}>
            <Button
              variant="secondary"
              icon={<PlusIcon size={16} strokeWidth={2.4} color={color("text")} />}
              onPress={() => {
                addSet(exercise.instanceId);
              }}
            >
              Add a set
            </Button>
            {next ? <Button onPress={onNext}>Next exercise</Button> : <Button onPress={onFinish}>Finish workout</Button>}
          </View>
        ) : null}
      </Surface>

      {open >= 0 && exercise.sets.length - open > 1 ? (
        <Text variant="caption" tone="textSecondary" numeric style={styles.after}>
          {exercise.sets.length - open === 2 ? "1 more set after this" : `${exercise.sets.length - open - 1} more sets after this`}
        </Text>
      ) : null}
      {next ? (
        <PressableScale
          hitSlop={8}
          accessibilityRole="button"
          accessibilityHint="Goes to it now"
          onPress={onNext}
          style={styles.after}
        >
          <Text variant="caption" tone="textSecondary" numeric>
            {`Next: ${next.exerciseName}, ${setsLine(next.sets.length, next.targetReps ?? String(next.sets[0]?.reps ?? 10), undefined, unit)}`}
          </Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  flex: { flex: 1, minWidth: 0 },
  place: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: space.xs },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  note: { flexDirection: "row", gap: space.sm, paddingHorizontal: space.xs },
  line: { borderTopWidth: 1 },
  allDone: { padding: space.lg, gap: space.sm },
  after: { paddingHorizontal: space.xs },
});
