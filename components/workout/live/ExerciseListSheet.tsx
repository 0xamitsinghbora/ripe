import { CheckIcon, PlusIcon } from "lucide-react-native";
import { ScrollView, StyleSheet } from "react-native";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import ModalSheet from "@/components/ui/ModalSheet";
import TextInput from "@/components/ui/TextInput";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { WorkoutSession } from "@/lib/workout/sessionTypes";

type Props = {
  visible: boolean;
  session: WorkoutSession;
  onClose: () => void;
  onPick: (instanceId: string) => void;
  onAdd: () => void;
  onDiscard: () => void;
};

/** The whole workout: jump to an exercise, add one, rename it or throw it away. */
export default function ExerciseListSheet({ visible, session, onClose, onPick, onAdd, onDiscard }: Props) {
  const { color } = useColors();
  const { updateTitle } = useWorkoutSession();
  const run = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <ModalSheet visible={visible} onClose={onClose}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TextInput
          label="Workout name"
          defaultValue={session.title}
          returnKeyType="done"
          onEndEditing={(e) => {
            updateTitle(e.nativeEvent.text.trim() || "Workout");
          }}
        />
        {session.exercises.length > 0 ? (
          <ListSection>
            {session.exercises.map((ex) => {
              const done = ex.sets.filter((s) => s.completed).length;
              const isDone = done > 0 && done === ex.sets.length;
              return (
                <ListRow
                  key={ex.instanceId}
                  title={ex.exerciseName}
                  subtitle={`${done} of ${ex.sets.length} sets done`}
                  trailing={isDone ? <CheckIcon size={18} strokeWidth={2.6} color={color("text")} /> : undefined}
                  onPress={run(() => {
                    onPick(ex.instanceId);
                  })}
                />
              );
            })}
          </ListSection>
        ) : null}
        <Button variant="secondary" icon={<PlusIcon size={18} color={color("text")} />} onPress={run(onAdd)}>
          Add exercise
        </Button>
        <Button variant="text" textProps={{ tone: "danger" }} onPress={run(onDiscard)}>
          Discard workout
        </Button>
      </ScrollView>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  body: { gap: space.lg, paddingHorizontal: space.xs, paddingBottom: space.xs },
});
