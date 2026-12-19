import { CheckIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = { label: string; text: string; onUndo: () => void };

/** A finished set. Tapping its check takes it back, with no question asked. */
export default function DoneSetRow({ label, text, onUndo }: Props) {
  const { color } = useColors();
  return (
    <View style={styles.row}>
      <Text variant="caption" weight="500" tone="textSecondary" style={styles.label}>
        {label}
      </Text>
      <Text weight="600" numeric style={styles.text}>
        {text}
      </Text>
      <PressableScale
        hitSlop={10}
        feedback="light"
        accessibilityRole="checkbox"
        accessibilityState={{ checked: true }}
        accessibilityLabel={`${label}, ${text}`}
        accessibilityHint="Marks it not done"
        onPress={onUndo}
        style={[styles.check, { backgroundColor: color("accent") }]}
      >
        <CheckIcon size={14} strokeWidth={3} color={color("onAccent")} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg },
  label: { width: 60 },
  text: { flex: 1, minWidth: 0 },
  check: { width: 24, height: 24, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});
