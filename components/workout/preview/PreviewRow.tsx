import { ArrowLeftRightIcon, DumbbellIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import IconTile from "@/components/ui/IconTile";
import PressableRow from "@/components/ui/PressableRow";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { setsLine } from "@/lib/workout/loads";
import type { RoutineExerciseTemplate } from "@/lib/workout/sessionTypes";
import { lineWeight } from "@/lib/workout/workoutHighlight";

type Props = { exercise: RoutineExerciseTemplate; onOpen: () => void; onSwap: () => void };

/** One exercise before the workout starts: tap for how to do it, or swap it. */
export default function PreviewRow({ exercise, onOpen, onSwap }: Props) {
  const { color } = useColors();
  const unit = useWeightUnit();
  const { workoutHistory } = useWorkoutSession();
  const detail = setsLine(exercise.targetSets, exercise.targetReps, lineWeight(exercise, workoutHistory), unit);
  return (
    <View style={styles.row}>
      <PressableRow
        accessibilityRole="button"
        accessibilityLabel={`${exercise.exerciseName}, ${detail}`}
        accessibilityHint="Shows how to do it"
        onPress={onOpen}
        style={styles.main}
      >
        <IconTile family="train" icon={DumbbellIcon} size={40} />
        <View style={styles.text}>
          <Text weight="600" numberOfLines={2}>
            {exercise.exerciseName}
          </Text>
          <Text variant="caption" tone="textSecondary" numeric>
            {detail}
          </Text>
        </View>
      </PressableRow>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Swap ${exercise.exerciseName}`}
        onPress={onSwap}
        style={styles.swap}
      >
        <ArrowLeftRightIcon size={18} color={color("textSecondary")} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  main: { flex: 1, minWidth: 0, minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md },
  text: { flex: 1, minWidth: 0, gap: 2 },
  swap: { width: 52, height: 52, alignItems: "center", justifyContent: "center" },
});
