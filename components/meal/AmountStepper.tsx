import { MinusIcon, PlusIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import PressableScale from "../ui/PressableScale";
import Text from "../ui/Text";
import { haptic } from "@/lib/ui/haptics";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  /** What's shown between − and +, already in the food's unit ("250 ml", "2 pcs", "1.5×"). */
  label: string;
  onStep: (dir: 1 | -1) => void;
  canLess: boolean;
  canMore: boolean;
};

/** "Amount  − 250 ml +" pill. The caller decides the unit and step. */
export default function AmountStepper({ label, onStep, canLess, canMore }: Props) {
  const { color } = useColors();

  const step = (dir: 1 | -1) => {
    if (dir === 1 ? !canMore : !canLess) return;
    haptic.selection();
    onStep(dir);
  };

  return (
    <View style={styles.row}>
      <Text variant="subhead" tone="textSecondary">
        Amount
      </Text>
      <View
        style={[
          styles.pill,
          continuousCurve,
          { backgroundColor: color("fill"), borderColor: color("border", 0.65) },
        ]}
        accessibilityRole="adjustable"
        accessibilityLabel="Amount"
        accessibilityValue={{ text: label }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => {
          step(e.nativeEvent.actionName === "increment" ? 1 : -1);
        }}
      >
        <PressableScale
          hitSlop={8}
          disabled={!canLess}
          onPress={() => {
            step(-1);
          }}
          accessibilityRole="button"
          accessibilityLabel="Less"
          style={[
            styles.btn,
            { backgroundColor: color("surfaceRaised") },
            !canLess && styles.dim,
          ]}
        >
          <MinusIcon size={16} color={color("text")} />
        </PressableScale>
        <Text variant="headline" numeric style={styles.value}>
          {label}
        </Text>
        <PressableScale
          hitSlop={8}
          disabled={!canMore}
          onPress={() => {
            step(1);
          }}
          accessibilityRole="button"
          accessibilityLabel="More"
          style={[
            styles.btn,
            { backgroundColor: color("surfaceRaised") },
            !canMore && styles.dim,
          ]}
        >
          <PlusIcon size={16} color={color("text")} />
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.xs,
  },
  // Filled pill, white round keys: reads as a control, not a wireframe.
  btn: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  dim: {
    opacity: 0.35,
  },
  value: {
    minWidth: 32,
    textAlign: "center",
  },
});
