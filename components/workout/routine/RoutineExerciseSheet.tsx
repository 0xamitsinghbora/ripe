import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ModalSheet from "@/components/ui/ModalSheet";
import Stepper from "@/components/ui/Stepper";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { space } from "@/lib/ui/tokens";
import formatElapsed from "@/lib/workout/utils/formatElapsed";
import type { RoutineExerciseTemplate } from "@/lib/workout/sessionTypes";

const REST_STEP = 15;

type Props = {
  template: RoutineExerciseTemplate | null;
  onClose: () => void;
  onChange: (changes: Partial<RoutineExerciseTemplate>) => void;
  onRemove: () => void;
};

/** Reps and rest for one exercise of a routine. */
export default function RoutineExerciseSheet({ template, onClose, onChange, onRemove }: Props) {
  // Kept while the sheet slides away, so it doesn't empty first.
  const [shown, setShown] = useState(template);
  if (template && template !== shown) setShown(template);

  return (
    <ModalSheet visible={template !== null} onClose={onClose}>
      {shown ? (
        <View style={styles.body}>
          <Text variant="title2" weight="800" accessibilityRole="header">
            {shown.exerciseName}
          </Text>
          <TextInput
            key={shown.exerciseId}
            label="Reps"
            defaultValue={shown.targetReps}
            placeholder="8-12"
            onChangeText={(text) => {
              if (text.trim()) onChange({ targetReps: text.trim() });
            }}
            returnKeyType="done"
          />
          <View style={styles.rest}>
            <Text weight="600" style={styles.flex}>
              Rest after each set
            </Text>
            <Stepper
              accessibilityLabel="Rest after each set"
              value={shown.restTimerSeconds}
              label={formatElapsed(shown.restTimerSeconds)}
              min={REST_STEP}
              max={600}
              onDecrement={() => {
                onChange({ restTimerSeconds: shown.restTimerSeconds - REST_STEP });
              }}
              onIncrement={() => {
                onChange({ restTimerSeconds: shown.restTimerSeconds + REST_STEP });
              }}
            />
          </View>
          <Button size="lg" onPress={onClose}>
            Done
          </Button>
          <Button variant="text" onPress={onRemove}>
            Remove from routine
          </Button>
        </View>
      ) : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg },
  rest: { flexDirection: "row", alignItems: "center", gap: space.md },
  flex: { flex: 1, minWidth: 0 },
});
