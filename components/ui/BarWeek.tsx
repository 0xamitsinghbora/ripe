import { StyleSheet, View } from "react-native";
import { barWeekMax, barWeekSummary, type BarDay } from "@/lib/ui/barWeek";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import Text from "./Text";
import { formatInteger } from "@/shared/math";

type Props = {
  days: readonly BarDay[];
  /** What the bars are, for screen readers: "Calories this week". */
  title: string;
  /** The one ink bar, with its value above. */
  highlightIndex?: number;
  /** A dashed line across the bars. */
  target?: number;
  /** Height of the tallest bar. */
  height?: number;
};

const MIN_BAR = 8;

/** Seven bars, one of them highlighted. A day with no data is a dashed outline. */
export default function BarWeek({ days, title, highlightIndex, target, height = 110 }: Props) {
  const { color } = useColors();
  const max = barWeekMax(days, target);
  const barHeight = (value: number) => Math.max(MIN_BAR, (value / max) * height);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={barWeekSummary(title, days, highlightIndex, target)}
    >
      <View style={[styles.bars, { height: height + VALUE_HEIGHT }]}>
        {target === undefined ? null : (
          <View style={[styles.target, { bottom: (target / max) * height, borderColor: color("goalLine") }]} />
        )}
        {days.map((day, i) => (
          <View key={day.name} style={styles.column}>
            {day.value !== null && i === highlightIndex ? (
              <Text variant="overline" numeric numberOfLines={1} style={styles.value}>
                {formatInteger(day.value)}
              </Text>
            ) : null}
            <View
              style={[
                styles.bar,
                day.value === null
                  ? { height: MIN_BAR * 3, borderWidth: 1.5, borderStyle: "dashed", borderColor: color("goalLine") }
                  : {
                      height: barHeight(day.value),
                      backgroundColor: color(i === highlightIndex ? "text" : "chartBar"),
                    },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.letters}>
        {days.map((day) => (
          <Text key={day.name} variant="caption" weight="600" tone="textSecondary" style={styles.letter}>
            {day.letter}
          </Text>
        ))}
      </View>
    </View>
  );
}

const VALUE_HEIGHT = 20;

const styles = StyleSheet.create({
  bars: { flexDirection: "row", alignItems: "flex-end", gap: space.sm },
  column: { flex: 1, minWidth: 0, alignItems: "center" },
  // Wider than its column: a four-digit value doesn't fit over one bar.
  value: { width: 56, textAlign: "center", letterSpacing: 0, marginBottom: 2 },
  bar: { alignSelf: "stretch", borderRadius: radius.xs, borderCurve: "continuous" },
  target: { position: "absolute", start: 0, end: 0, height: 0, borderTopWidth: 1.5, borderStyle: "dashed" },
  letters: { flexDirection: "row", gap: space.sm, marginTop: space.sm },
  letter: { flex: 1, textAlign: "center" },
});
