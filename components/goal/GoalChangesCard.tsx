import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import type { GoalChange } from "@/lib/nutrition/goalChanges";
import { space } from "@/lib/ui/tokens";

/** The old numbers struck through beside the new ones, before anything is saved. */
export default function GoalChangesCard({ changes, note }: { changes: readonly GoalChange[]; note?: string }) {
  return (
    <Surface padding="lg" style={styles.card}>
      <Text variant="overline" tone="textSecondary">
        What changes
      </Text>
      {changes.map(({ label, from, to }) => (
        <View
          key={label}
          accessible
          accessibilityLabel={from ? `${label}: from ${from} to ${to}` : `${label}: ${to}`}
          style={styles.row}
        >
          <Text weight="600" style={styles.label}>
            {label}
          </Text>
          {from ? (
            <Text variant="subhead" weight="500" tone="textSecondary" numeric style={styles.old}>
              {from}
            </Text>
          ) : null}
          <Text weight="800" numeric style={styles.next}>
            {to}
          </Text>
        </View>
      ))}
      {note ? (
        <Text variant="caption" tone="textSecondary">
          {note}
        </Text>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: space.sm },
  label: { flex: 1, minWidth: 100 },
  old: { textDecorationLine: "line-through" },
  next: { textAlign: "right" },
});
