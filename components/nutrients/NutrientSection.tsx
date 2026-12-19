import { StyleSheet, View } from "react-native";
import ListSection from "@/components/ui/ListSection";
import Text from "@/components/ui/Text";
import { nutrientNumber, type NutrientRow } from "@/lib/nutrition/nutrientRows";
import { radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import NutrientBar from "./NutrientBar";

function Row({ row }: { row: NutrientRow }) {
  const { color } = useColors();
  const { data } = useColorFamily(row.family ?? "carbs");
  const percent = row.target ? Math.round((row.value / row.target) * 100) : undefined;
  const amount = `${nutrientNumber(row.value)} ${row.unit}`;
  return (
    <View
      accessible
      accessibilityLabel={`${row.label}, ${amount}${percent === undefined ? "" : `, ${percent}% of the day`}`}
      style={styles.row}
    >
      <View style={styles.line}>
        <View style={[styles.dot, { backgroundColor: row.family ? data : color("textTertiary") }]} />
        <Text weight="600" numberOfLines={1} style={styles.name}>
          {row.label}
        </Text>
        <Text variant="callout" weight="800" numeric>
          {amount}
        </Text>
        <Text variant="caption" tone="textSecondary" numeric style={styles.percent}>
          {percent === undefined ? "" : `${percent}%`}
        </Text>
      </View>
      {row.target ? <NutrientBar ratio={row.value / row.target} family={row.family} /> : null}
    </View>
  );
}

/** One group of nutrients: amount, share of the day, and a bar each. Nothing when it's empty. */
export default function NutrientSection({ title, rows }: { title: string; rows: NutrientRow[] }) {
  if (rows.length === 0) return null;
  return (
    <ListSection title={title}>
      {rows.map((row) => (
        <Row key={row.id} row={row} />
      ))}
    </ListSection>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.sm },
  line: { flexDirection: "row", alignItems: "center", gap: 10 },
  dot: { width: 10, height: 10, borderRadius: radius.full },
  name: { flex: 1, minWidth: 0 },
  percent: { width: 42, textAlign: "right" },
});
