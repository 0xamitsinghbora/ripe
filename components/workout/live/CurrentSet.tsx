import { CheckIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { weightInUnit, weightToKg } from "@/lib/units/conversions";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { isBodyweight, isTimed, steppedWeight, weightHint } from "@/lib/workout/loads";
import { setText } from "@/lib/workout/sessionLog";
import type { WorkoutSessionExercise, WorkoutSet } from "@/lib/workout/sessionTypes";
import TimedSet from "./TimedSet";
import ValueBox from "./ValueBox";

type Props = {
  exercise: WorkoutSessionExercise;
  set: WorkoutSet;
  label: string;
  /** Shows the weight for a bodyweight move too, when it's done with extra weight. */
  withWeight: boolean;
  onDone: (reps?: number) => void;
};

/** The set being done now: filled in already, so most sets are one tap on Done. */
export default function CurrentSet({ exercise, set, label, withWeight, onDone }: Props) {
  const { color } = useColors();
  const unit = useWeightUnit();
  const { updateSet } = useWorkoutSession();
  const timed = isTimed(exercise);
  const showsWeight = !isBodyweight(exercise) || set.weight > 0 || withWeight;
  const change = (updates: Partial<WorkoutSet>) => {
    updateSet(exercise.instanceId, set.id, updates);
  };

  return (
    <View style={[styles.area, { backgroundColor: color("bg", 0.6) }]}>
      <View style={styles.head}>
        <Text variant="callout" weight="700">
          {label}
        </Text>
        <Text variant="caption" tone="textSecondary" numeric style={styles.last}>
          {set.previous ? `Last time: ${setText(set.previous, exercise, unit)}` : "First time"}
        </Text>
      </View>
      {showsWeight || !timed ? (
        <View style={styles.boxes}>
          {showsWeight ? (
            <ValueBox
              label="Weight"
              unit={unit}
              hint={weightHint(exercise)}
              decimals
              value={weightInUnit(set.weight, unit)}
              onChange={(value) => {
                change({ weight: weightToKg(value, unit) });
              }}
              onStep={(direction) => {
                change({ weight: steppedWeight(exercise.equipment, set.weight, direction, unit) });
              }}
            />
          ) : null}
          {timed ? null : (
            <ValueBox
              label="Reps"
              unit="reps"
              value={set.reps}
              onChange={(value) => {
                change({ reps: Math.round(value) });
              }}
              onStep={(direction) => {
                change({ reps: Math.max(0, set.reps + direction) });
              }}
            />
          )}
        </View>
      ) : null}
      {timed ? (
        <TimedSet
          key={set.id}
          seconds={set.reps}
          onChange={(reps) => {
            change({ reps });
          }}
          onDone={onDone}
        />
      ) : (
        <Button
          size="lg"
          haptics={false}
          disabled={set.reps <= 0}
          icon={<CheckIcon size={20} strokeWidth={2.6} color={color("onAccent")} />}
          accessibilityLabel={`${label} done, ${setText(set, exercise, unit)}`}
          onPress={() => {
            haptic.success();
            onDone();
          }}
        >
          Done
        </Button>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  area: { padding: space.lg, gap: space.md },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  last: { flex: 1, minWidth: 0, textAlign: "right" },
  boxes: { flexDirection: "row", gap: space.sm },
});
