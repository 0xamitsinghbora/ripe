import { CalculatorIcon, MinusIcon, PlusIcon, Trash2Icon, WeightIcon } from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import ModalSheet from "@/components/ui/ModalSheet";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { space } from "@/lib/ui/tokens";
import { isBodyweight, isTimed } from "@/lib/workout/loads";
import type { WorkoutSessionExercise, WorkoutSetType } from "@/lib/workout/sessionTypes";

const TYPES: Record<string, WorkoutSetType> = {
  Normal: "normal",
  "Warm-up": "warmup",
  "Drop set": "dropset",
  "To failure": "failure",
};

type Props = {
  visible: boolean;
  exercise: WorkoutSessionExercise;
  onClose: () => void;
  onAddWeight: () => void;
  onPlates: () => void;
};

/** The things a set needs now and then, kept off the main screen. */
export default function ExerciseMoreSheet({ visible, exercise, onClose, onAddWeight, onPlates }: Props) {
  const { addSet, removeSet, updateSetType, removeExercise } = useWorkoutSession();
  const open = exercise.sets.find((s) => !s.completed);
  const last = exercise.sets.at(-1);
  const type = Object.keys(TYPES).find((label) => TYPES[label] === open?.type) ?? "Normal";
  const run = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <ModalSheet visible={visible} onClose={onClose}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        <Text variant="title2" weight="800" accessibilityRole="header">
          {exercise.exerciseName}
        </Text>
        {open ? (
          <View style={styles.type}>
            <Text variant="caption" weight="600" tone="textSecondary">
              This set is
            </Text>
            <SegmentedControl
              options={Object.keys(TYPES)}
              selectedOption={type}
              onChange={(label) => {
                updateSetType(exercise.instanceId, open.id, TYPES[label]);
              }}
            />
          </View>
        ) : null}
        <ListSection>
          <ListRow
            icon={PlusIcon}
            title="Add a set"
            chevron={false}
            onPress={run(() => {
              addSet(exercise.instanceId);
            })}
          />
          {last && !last.completed && exercise.sets.length > 1 ? (
            <ListRow
              icon={MinusIcon}
              title="One set less"
              chevron={false}
              onPress={run(() => {
                removeSet(exercise.instanceId, last.id);
              })}
            />
          ) : null}
          {isBodyweight(exercise) && !isTimed(exercise) && open ? (
            <ListRow icon={WeightIcon} title="Add extra weight" chevron={false} onPress={run(onAddWeight)} />
          ) : null}
          {exercise.equipment.toLowerCase().includes("barbell") && open ? (
            <ListRow icon={CalculatorIcon} title="Which plates to load" onPress={run(onPlates)} />
          ) : null}
        </ListSection>
        <ListSection>
          <ListRow
            icon={Trash2Icon}
            title="Remove exercise"
            destructive
            chevron={false}
            onPress={run(() => {
              removeExercise(exercise.instanceId);
            })}
          />
        </ListSection>
      </ScrollView>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  body: { gap: space.lg, paddingHorizontal: space.xs, paddingBottom: space.xs },
  type: { gap: space.sm },
});
