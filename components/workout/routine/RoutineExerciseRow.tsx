import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useReducedMotion, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import PressableRow from "@/components/ui/PressableRow";
import Stepper from "@/components/ui/Stepper";
import Text from "@/components/ui/Text";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { setsLine } from "@/lib/workout/loads";
import type { RoutineExerciseTemplate } from "@/lib/workout/sessionTypes";

/** Every row is this tall, so a drag knows which place it is over. */
export const ROUTINE_ROW_HEIGHT = 76;

export type Drag = { from: SharedValue<number>; offset: SharedValue<number> };

type Props = {
  template: RoutineExerciseTemplate;
  index: number;
  count: number;
  drag: Drag;
  onMove: (from: number, to: number) => void;
  onSets: (sets: number) => void;
  onEdit: () => void;
};

const MAX_SETS = 10;

/**
 * One exercise in a routine: drag the handle to move it, tap it for reps and
 * rest. Screen readers get "Move up" and "Move down" instead of the drag.
 */
export default function RoutineExerciseRow({ template, index, count, drag, onMove, onSets, onEdit }: Props) {
  const { color } = useColors();
  const reduceMotion = useReducedMotion();
  const { from, offset } = drag;

  const pan = Gesture.Pan()
    .onStart(() => {
      from.set(index);
      offset.set(0);
      scheduleOnRN(haptic.selection);
    })
    .onUpdate((e) => {
      offset.set(e.translationY);
    })
    .onEnd(() => {
      const to = Math.min(count - 1, Math.max(0, index + Math.round(offset.get() / ROUTINE_ROW_HEIGHT)));
      if (to !== index) scheduleOnRN(onMove, index, to);
    })
    .onFinalize(() => {
      from.set(-1);
      offset.set(0);
    });

  const moving = useAnimatedStyle(() => {
    const dragged = from.get();
    if (dragged === index) return { transform: [{ translateY: offset.get() }], zIndex: 1, opacity: 0.94 };
    if (dragged < 0) return { transform: [{ translateY: 0 }], zIndex: 0, opacity: 1 };
    // The rows between here and there make room.
    const over = dragged + Math.round(offset.get() / ROUTINE_ROW_HEIGHT);
    const shift =
      index > dragged && index <= over ? -ROUTINE_ROW_HEIGHT : index < dragged && index >= over ? ROUTINE_ROW_HEIGHT : 0;
    return {
      transform: [{ translateY: reduceMotion ? shift : withTiming(shift, { duration: 140 }) }],
      zIndex: 0,
      opacity: 1,
    };
  });

  return (
    <Animated.View style={[styles.row, { backgroundColor: color("surface"), borderColor: color("border") }, index > 0 && styles.line, moving]}>
      <GestureDetector gesture={pan}>
        <View
          // Claims the touch: the modal's tap-to-hide-keyboard would take it and cancel the drag.
          onStartShouldSetResponder={() => true}
          style={styles.handle}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.bar, { backgroundColor: color("textSecondary", 0.5) }]} />
          ))}
        </View>
      </GestureDetector>
      <PressableRow
        accessibilityRole="button"
        accessibilityLabel={`${template.exerciseName}, ${template.targetSets} sets of ${template.targetReps}`}
        accessibilityHint="Opens reps and rest"
        accessibilityActions={[
          ...(index > 0 ? [{ name: "up", label: "Move up" }] : []),
          ...(index < count - 1 ? [{ name: "down", label: "Move down" }] : []),
        ]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === "up") onMove(index, index - 1);
          if (nativeEvent.actionName === "down") onMove(index, index + 1);
        }}
        onPress={onEdit}
        style={styles.text}
      >
        <Text weight="600" numberOfLines={2}>
          {template.exerciseName}
        </Text>
        <Text variant="caption" tone="textSecondary" numeric numberOfLines={1}>
          {setsLine(template.targetSets, template.targetReps, undefined, "kg")}
        </Text>
      </PressableRow>
      <View style={styles.sets}>
        <Stepper
          accessibilityLabel={`${template.exerciseName} sets`}
          value={template.targetSets}
          label={String(template.targetSets)}
          min={1}
          max={MAX_SETS}
          onDecrement={() => {
            onSets(template.targetSets - 1);
          }}
          onIncrement={() => {
            onSets(template.targetSets + 1);
          }}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { height: ROUTINE_ROW_HEIGHT, flexDirection: "row", alignItems: "center", paddingEnd: space.md },
  line: { borderTopWidth: 1 },
  handle: { width: 44, height: "100%", alignItems: "center", justifyContent: "center", gap: 3 },
  // The stepper aligns itself to the top; this keeps it in the middle.
  sets: { flexShrink: 0 },
  bar: { width: 14, height: 2 },
  text: { flex: 1, minWidth: 0, height: "100%", justifyContent: "center", gap: 2, paddingEnd: space.sm },
});
