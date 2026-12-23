import { StyleSheet, View } from "react-native";
import Text from "@/components/ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  total: number;
  /** 0-based; this segment and the ones before it are filled. */
  current: number;
  /** What the current segment is ("Training", "3 of 9"). */
  label: string;
};

/** Where you are: one short bar per part, with the part's name. */
export default function SectionProgress({ total, current, label }: Props) {
  const { color } = useColors();
  return (
    <View style={styles.row}>
      <View
        style={styles.bars}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: total, now: Math.min(total, current + 1) }}
      >
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[styles.bar, { backgroundColor: color(i <= current ? "text" : "switchOff") }]} />
        ))}
      </View>
      <Text variant="caption" tone="textSecondary" numeric>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.md },
  bars: { flex: 1, flexDirection: "row", gap: space.xs },
  bar: { flex: 1, height: 4, borderRadius: radius.full },
});
