import { CompassIcon } from "lucide-react-native";
import { useState } from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ModalSheet from "@/components/ui/ModalSheet";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { getExerciseDemo } from "@/lib/workout/exerciseDemos";
import { exerciseCues, feelItIn, progression } from "@/lib/workout/exerciseGuide";
import { getMachineSpotGuide } from "@/lib/workout/exerciseMachineGuide";
import { getMuscleHighlight } from "@/lib/workout/muscleHighlight";
import type { SwapChoice } from "@/lib/workout/swapCandidates";
import ExerciseVideoPlayer from "./ExerciseVideoPlayer";
import MuscleHighlight from "./MuscleHighlight";
import useSwapOptions from "./useSwapOptions";

type Exercise = { exerciseId: string; exerciseName: string; weightKg?: number };

type Props = {
  /** The exercise to show; null closes the sheet. */
  exercise: Exercise | null;
  onClose: () => void;
  /** Offers the easier and harder versions. Left out where nothing can be swapped. */
  onSwap?: (choice: SwapChoice) => void;
};

/** TR-08: beginner-friendly machine guide, short YouTube demo, cues, and muscle map. */
export default function ExerciseDemoSheet({ exercise, onClose, onSwap }: Props) {
  // Kept while the sheet slides away, so it doesn't empty first.
  const [shown, setShown] = useState<Exercise | null>(exercise);
  if (exercise && exercise.exerciseId !== shown?.exerciseId) setShown(exercise);

  return (
    <ModalSheet visible={exercise !== null} onClose={onClose}>
      {shown ? <Guide key={shown.exerciseId} exercise={shown} onSwap={onSwap} /> : null}
    </ModalSheet>
  );
}

function Guide({ exercise, onSwap }: { exercise: Exercise; onSwap?: (choice: SwapChoice) => void }) {
  const { color } = useColors();
  const options = { ...useSwapOptions(), weightKg: exercise.weightKg };
  const { exerciseId, exerciseName } = exercise;
  const demo = getExerciseDemo(exerciseId, exerciseName);
  const known = exerciseCues(exerciseId).length > 0 ? exerciseId : exerciseName;
  const machine = getMachineSpotGuide(known);
  const cues = exerciseCues(known);
  const feel = feelItIn(known);
  const muscles = getMuscleHighlight(known);
  const easier = onSwap && progression(exercise, "easier", options);
  const harder = onSwap && progression(exercise, "harder", options);

  return (
    <>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <ExerciseVideoPlayer demo={demo} name={exerciseName} />
        <Text variant="title2" weight="800" accessibilityRole="header">
          {exerciseName}
        </Text>
        {machine ? (
          <Surface padding="md" style={styles.machineCard}>
            <View style={styles.machineHead}>
              <CompassIcon size={16} color={color("textSecondary")} />
              <Text variant="caption" weight="700" tone="textSecondary">
                What to look for
              </Text>
            </View>
            <Text variant="callout" weight="700">
              {machine.commonLabel}
            </Text>
            <Text variant="callout" weight="500" tone="textSecondary">
              {machine.howToSpot}
            </Text>
            <Text variant="caption" weight="600" tone="text">
              Setup: {machine.quickSetup}
            </Text>
            {machine.stationNote ? (
              <Text variant="caption" tone="textTertiary">
                {machine.stationNote}
              </Text>
            ) : null}
          </Surface>
        ) : null}
        {cues.map((cue, i) => (
          <View key={cue} style={styles.cue}>
            <View style={[styles.number, { backgroundColor: color("accent") }]}>
              <Text variant="caption" weight="800" tone="onAccent" maxFontSizeMultiplier={1.2}>
                {i + 1}
              </Text>
            </View>
            <Text variant="callout" weight="500" style={styles.flex}>
              {cue}
            </Text>
          </View>
        ))}
        {feel || muscles ? (
          <Surface padding="md" style={styles.feelRow}>
            <View style={styles.feelText}>
              <Text variant="callout" weight="700">
                You should feel it in
              </Text>
              {feel ? (
                <Text variant="callout" weight="500" tone="textSecondary">
                  {feel}
                </Text>
              ) : null}
            </View>
            {muscles ? <MuscleHighlight highlight={muscles} /> : null}
          </Surface>
        ) : null}
        <Button
          variant="text"
          onPress={() => {
            void Linking.openURL(demo.videoUrl);
          }}
        >
          {demo.isRipeVideo ? "Open on YouTube" : "Watch a video"}
        </Button>
      </ScrollView>
      {onSwap && (easier ?? harder) ? (
        <View style={styles.versions}>
          {easier ? (
            <Button
              variant="secondary"
              accessibilityLabel={`Easier version: ${easier.exerciseName}`}
              onPress={() => {
                onSwap(easier);
              }}
              style={styles.flex}
            >
              Easier version
            </Button>
          ) : null}
          {harder ? (
            <Button
              variant="secondary"
              accessibilityLabel={`Harder version: ${harder.exerciseName}`}
              onPress={() => {
                onSwap(harder);
              }}
              style={styles.flex}
            >
              Harder version
            </Button>
          ) : null}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  body: { gap: space.md, paddingBottom: space.xs },
  machineCard: { gap: 4 },
  machineHead: { flexDirection: "row", alignItems: "center", gap: space.xs },
  cue: { flexDirection: "row", gap: space.md },
  number: { width: 24, height: 24, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  flex: { flex: 1, minWidth: 0 },
  feelRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  feelText: { flex: 1, minWidth: 0, gap: 2 },
  versions: { flexDirection: "row", gap: space.sm },
});
