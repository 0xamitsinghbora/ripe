import { StyleSheet, View } from "react-native";
import PressableRow from "@/components/ui/PressableRow";
import Text from "@/components/ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import TickCircle from "./TickCircle";

type Props = {
  name: string;
  amount: string;
  /** Usually in the user's kitchen already. */
  isAtHome: boolean;
  isChecked: boolean;
  onToggle: () => void;
};

/** One thing to buy. The whole row ticks it. */
export default function ShoppingRow({ name, amount, isAtHome, isChecked, onToggle }: Props) {
  const { color } = useColors();
  return (
    <PressableRow accessibilityRole="checkbox" accessibilityState={{ checked: isChecked }} onPress={onToggle} style={styles.row}>
      <TickCircle state={isChecked ? "done" : "open"} />
      <View style={styles.name}>
        <Text weight="600" tone={isChecked ? "textSecondary" : "text"} style={isChecked ? styles.struck : undefined}>
          {name}
        </Text>
        {isAtHome && !isChecked ? (
          <View style={[styles.home, { backgroundColor: color("fill") }]}>
            <Text variant="caption" weight="600" tone="textSecondary">
              At home
            </Text>
          </View>
        ) : null}
      </View>
      <Text variant="subhead" weight="500" tone="textSecondary" numeric style={styles.amount}>
        {amount}
      </Text>
    </PressableRow>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 52, paddingHorizontal: 14, paddingVertical: space.sm },
  name: { flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm },
  struck: { textDecorationLine: "line-through" },
  home: { paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.full },
  amount: { flexShrink: 0, maxWidth: "38%", textAlign: "right" },
});
