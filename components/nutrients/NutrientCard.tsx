import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { nutrientNumber, type NutrientRow } from "@/lib/nutrition/nutrientRows";
import type { NutrientStatus } from "@/lib/nutrition/nutrientStatus";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import NutrientBar from "./NutrientBar";

/** One nutrient of the day: how it's going in words, the bar, the numbers. */
export default function NutrientCard({ row, status }: { row: NutrientRow & { target: number }; status: NutrientStatus }) {
  const { color } = useColors();
  const { needsAttention } = status;
  const numbers = `${nutrientNumber(row.value)} of ${nutrientNumber(row.target)} ${row.unit}`;
  return (
    <Surface
      padding="md"
      accessible
      accessibilityLabel={`${row.label}, ${status.label}, ${numbers}${row.kind === "limit" ? " at most" : ""}`}
      style={styles.card}
    >
      <View style={styles.top}>
        <Text weight="700" numberOfLines={2} style={styles.name}>
          {row.label}
        </Text>
        <View style={[styles.pill, { backgroundColor: color(needsAttention ? "accent" : "fill") }]}>
          <Text variant="caption" weight="700" color={color(needsAttention ? "onAccent" : "textSecondary")}>
            {status.label}
          </Text>
        </View>
      </View>
      <NutrientBar ratio={row.value / row.target} family={row.family} isAlert={needsAttention} />
      <Text variant="caption" tone="textSecondary" numeric>
        {`${numbers}${row.kind === "limit" ? " at most" : ""}`}
      </Text>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  top: { minHeight: 28, flexDirection: "row", alignItems: "center", gap: space.md },
  name: { flex: 1, minWidth: 0 },
  pill: { paddingHorizontal: 10, paddingVertical: space.xs, borderRadius: radius.full },
});
