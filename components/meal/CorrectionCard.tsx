import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { formatAmount } from "@/lib/food/formatAmount";
import type { CorrectionDiff } from "@/lib/meal/correctionDiff";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatNumber } from "@/shared/math";

/** What a correction would change: only those foods, old number struck out, then the new total. */
export default function CorrectionCard({ diff }: { diff: CorrectionDiff }) {
  const { color } = useColors();
  return (
    <Surface padding="lg" style={styles.card}>
      {diff.rows.map((row) => {
        const shown = row.after ?? row.before;
        return (
          <View
            key={`${row.name}-${row.before?.grams}-${row.after?.grams}`}
            style={styles.row}
            accessible
            accessibilityLabel={`${row.name}, ${row.before ? `was ${row.before.kcal}` : "new"}, ${row.after ? `now ${row.after.kcal} calories` : "removed"}`}
          >
            <View style={styles.text}>
              <Text weight="600" style={row.after ? null : styles.struck} tone={row.after ? "text" : "textSecondary"}>
                {row.name}
              </Text>
              {shown ? (
                <Text variant="caption" tone="textSecondary" numeric>
                  {formatAmount(row.name, shown.grams)}
                </Text>
              ) : null}
            </View>
            <Text variant="subhead" tone="textSecondary" numeric style={row.before ? styles.struck : null}>
              {row.before ? formatNumber(row.before.kcal) : "new"}
            </Text>
            {row.after ? (
              <Text weight="800" numeric>
                {formatNumber(row.after.kcal)}
              </Text>
            ) : null}
          </View>
        );
      })}
      <View style={[styles.line, { backgroundColor: color("border") }]} />
      <View style={styles.row}>
        <Text weight="600" style={styles.text}>
          New total
        </Text>
        <Text variant="title2" numeric>
          {`${formatNumber(diff.totalBefore)} → ${formatNumber(diff.totalAfter)} kcal`}
        </Text>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  text: { flex: 1, minWidth: 0 },
  struck: { textDecorationLine: "line-through" },
  line: { height: StyleSheet.hairlineWidth },
});
