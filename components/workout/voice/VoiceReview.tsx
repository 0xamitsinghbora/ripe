import { DumbbellIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ListSection from "@/components/ui/ListSection";
import Text from "@/components/ui/Text";
import TileRow from "@/components/ui/TileRow";
import { Toast } from "@/components/ui/Toast";
import ExercisePickerModal from "@/components/workout/session/ExercisePickerModal";
import { space } from "@/lib/ui/tokens";
import { spokenSets, withExercise, withSetAdded } from "@/lib/workout/voiceReview";
import { saveVoiceExerciseAlias } from "@/lib/workout/voiceWorkoutStorage";
import type { VoiceWorkoutExercise, VoiceWorkoutParseResponse } from "@/shared/api";
import type { WeightUnit } from "@/shared/domain";
import VoiceExerciseSheet from "./VoiceExerciseSheet";

type Props = {
  workout: VoiceWorkoutParseResponse;
  transcript: string;
  unit: WeightUnit;
  onChange: (next: VoiceWorkoutParseResponse) => void;
  onEditWords: () => void;
};

/** What was understood, one line per exercise. Tap one to correct it. */
export default function VoiceReview({ workout, transcript, unit, onChange, onEditWords }: Props) {
  const [editing, setEditing] = useState<number | null>(null);
  /** Which exercise the picker replaces; "new" adds one. */
  const [picking, setPicking] = useState<number | "new" | null>(null);
  const { exercises } = workout;

  const setExercises = (next: VoiceWorkoutExercise[]) => {
    onChange({ ...workout, exercises: next });
  };

  return (
    <View style={styles.stack}>
      <View>
        <Text variant="title2" weight="700">{`“${transcript.trim()}”`}</Text>
        <Button variant="text" onPress={onEditWords} style={styles.edit}>
          Change the words
        </Button>
      </View>

      {exercises.length > 0 ? (
        <ListSection title="Tap one to correct it">
          {exercises.map((ex, i) => (
            <TileRow
              key={`${ex.normalized_name}-${i}`}
              family="train"
              icon={DumbbellIcon}
              title={ex.normalized_name}
              subtitle={spokenSets(ex.sets)}
              onPress={() => {
                setEditing(i);
              }}
            />
          ))}
        </ListSection>
      ) : (
        <Text tone="textSecondary">
          No exercises found in that. Change the words, or add an exercise yourself.
        </Text>
      )}
      {workout.ambiguities.length > 0 ? (
        <View style={styles.notes}>
          <Text variant="caption" weight="700" tone="warning">
            Worth a check
          </Text>
          {workout.ambiguities.map((note) => (
            <Text key={note} variant="caption" tone="textSecondary">
              {note}
            </Text>
          ))}
        </View>
      ) : null}
      <Button
        variant="text"
        onPress={() => {
          setPicking("new");
        }}
      >
        + Add exercise
      </Button>

      <VoiceExerciseSheet
        exercise={editing === null ? null : (exercises.at(editing) ?? null)}
        unit={unit}
        onChange={(next) => {
          setExercises(exercises.map((ex, i) => (i === editing ? next : ex)));
        }}
        onPickOther={() => {
          setPicking(editing);
          setEditing(null);
        }}
        onRemove={() => {
          const before = exercises;
          setExercises(exercises.filter((_, i) => i !== editing));
          setEditing(null);
          Toast.show({
            text: "Exercise removed",
            action: {
              label: "Undo",
              onPress: () => {
                setExercises(before);
              },
            },
          });
        }}
        onClose={() => {
          setEditing(null);
        }}
      />
      <ExercisePickerModal
        visible={picking !== null}
        onClose={() => {
          setPicking(null);
        }}
        onSelect={(picked) => {
          if (typeof picking === "number") {
            const said = exercises[picking].raw_name || exercises[picking].normalized_name;
            // Next time the same words mean this exercise.
            if (said.toLowerCase() !== picked.name.toLowerCase()) saveVoiceExerciseAlias(said, picked.name);
            setExercises(exercises.map((ex, i) => (i === picking ? withExercise(ex, picked) : ex)));
          } else {
            const empty = { raw_name: picked.name, normalized_name: picked.name, sets: [] };
            setExercises([...exercises, withSetAdded(withExercise(empty, picked), unit)]);
            setEditing(exercises.length);
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  edit: { alignSelf: "flex-start", paddingHorizontal: 0 },
  notes: { gap: space.xs, paddingHorizontal: space.xs },
});
