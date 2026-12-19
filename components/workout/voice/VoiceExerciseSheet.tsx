import { ArrowLeftRightIcon, Trash2Icon, XIcon } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import ModalSheet from "@/components/ui/ModalSheet";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { withSetAdded, withSetChanged, withSetRemoved } from "@/lib/workout/voiceReview";
import type { VoiceWorkoutExercise } from "@/shared/api";
import type { WeightUnit } from "@/shared/domain";
import { parseLocaleFloat } from "@/shared/math";

type Props = {
  /** The exercise to correct; null closes the sheet. */
  exercise: VoiceWorkoutExercise | null;
  unit: WeightUnit;
  onChange: (next: VoiceWorkoutExercise) => void;
  onPickOther: () => void;
  onRemove: () => void;
  onClose: () => void;
};

/** Corrects one exercise that was heard: which one it is, and its sets. */
export default function VoiceExerciseSheet({ exercise, unit, onChange, onPickOther, onRemove, onClose }: Props) {
  const { color } = useColors();
  // Kept while the sheet slides away, so it doesn't empty first.
  const [shown, setShown] = useState(exercise);
  if (exercise && exercise !== shown) setShown(exercise);
  const ex = shown;

  return (
    <ModalSheet visible={exercise !== null} onClose={onClose}>
      {ex ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text variant="title2" weight="800" accessibilityRole="header">
            {ex.normalized_name}
          </Text>
          {ex.sets.map((set, i) => (
            <View key={`${ex.sets.length}-${i}`} style={styles.set}>
              <Text variant="caption" weight="600" tone="textSecondary" style={styles.number}>
                {`Set ${i + 1}`}
              </Text>
              <TextInput
                defaultValue={set.weight > 0 ? String(set.weight) : ""}
                placeholder="0"
                suffix={set.unit}
                keyboardType="decimal-pad"
                accessibilityLabel={`Set ${i + 1} weight`}
                containerStyle={styles.flex}
                onChangeText={(text) => {
                  const weight = parseLocaleFloat(text);
                  onChange(withSetChanged(ex, i, { weight: Number.isFinite(weight) ? Math.max(0, weight) : 0 }));
                }}
              />
              <TextInput
                defaultValue={String(set.reps)}
                placeholder="0"
                suffix="reps"
                keyboardType="number-pad"
                accessibilityLabel={`Set ${i + 1} reps`}
                containerStyle={styles.flex}
                onChangeText={(text) => {
                  const reps = parseInt(text, 10);
                  if (reps > 0) onChange(withSetChanged(ex, i, { reps }));
                }}
              />
              {ex.sets.length > 1 ? (
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={`Remove set ${i + 1}`}
                  onPress={() => {
                    onChange(withSetRemoved(ex, i));
                  }}
                  style={styles.remove}
                >
                  <XIcon size={18} color={color("textSecondary")} />
                </PressableScale>
              ) : null}
            </View>
          ))}
          <Button
            variant="text"
            onPress={() => {
              onChange(withSetAdded(ex, unit));
            }}
          >
            + Add a set
          </Button>
          <ListSection>
            <ListRow icon={ArrowLeftRightIcon} title="It was another exercise" onPress={onPickOther} />
            <ListRow icon={Trash2Icon} title="Remove exercise" destructive chevron={false} onPress={onRemove} />
          </ListSection>
          <Button size="lg" onPress={onClose}>
            Done
          </Button>
        </ScrollView>
      ) : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  body: { gap: space.md, paddingHorizontal: space.xs, paddingBottom: space.xs },
  set: { flexDirection: "row", alignItems: "center", gap: space.sm },
  number: { width: 44 },
  flex: { flex: 1, minWidth: 0 },
  remove: { width: 36, height: 44, alignItems: "center", justifyContent: "center" },
});
