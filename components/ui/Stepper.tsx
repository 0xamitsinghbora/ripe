import { StyleSheet, View } from "react-native";
import { MinusIcon, PlusIcon, type LucideIcon } from "lucide-react-native";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import PressableScale from "./PressableScale";
import Text from "./Text";

type Props = {
  value: number;
  /** What to show between the buttons ("1 bowl", "12 kg"). Left out: just the buttons, for a value shown beside them. */
  label?: string;
  /** What a screen reader says for the value, when `label` isn't it. */
  valueText?: string;
  onDecrement: () => void;
  onIncrement: () => void;
  min?: number;
  max?: number;
  /** What is being changed ("Dal tadka amount"). */
  accessibilityLabel: string;
};

const BUTTON = 40;

/** − value +, in a pill. Screen readers get one adjustable control that says each new value. */
export default function Stepper({
  value,
  label,
  valueText = label ?? String(value),
  onDecrement,
  onIncrement,
  min = -Infinity,
  max = Infinity,
  accessibilityLabel,
}: Props) {
  const { color } = useColors();
  const canDown = value > min;
  const canUp = value < max;

  const button = (Glyph: LucideIcon, enabled: boolean, onPress: () => void, actionLabel: string) => (
    <PressableScale
      feedback="selection"
      hitSlop={4}
      disabled={!enabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={actionLabel}
      style={styles.button}
    >
      <Glyph size={18} strokeWidth={2.25} color={color(enabled ? "text" : "textTertiary")} />
    </PressableScale>
  );

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: valueText }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (nativeEvent.actionName === "increment" && canUp) onIncrement();
        if (nativeEvent.actionName === "decrement" && canDown) onDecrement();
      }}
      style={[styles.pill, { backgroundColor: color("fill") }]}
    >
      {button(MinusIcon, canDown, onDecrement, `Decrease ${accessibilityLabel}`)}
      {label === undefined ? null : (
        <Text variant="subhead" weight="700" numeric style={styles.value}>
          {label}
        </Text>
      )}
      {button(PlusIcon, canUp, onIncrement, `Increase ${accessibilityLabel}`)}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", borderRadius: radius.full, padding: 2 },
  button: { width: BUTTON, height: BUTTON, alignItems: "center", justifyContent: "center" },
  value: { minWidth: 30, textAlign: "center", paddingHorizontal: space.xs },
});
