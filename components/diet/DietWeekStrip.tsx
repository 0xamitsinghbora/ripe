import { format, isSameDay } from "date-fns";
import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = { days: Date[]; today: Date; selected: Date; onSelect: (day: Date) => void };

/** The week's seven days; the one shown is ink, and today keeps a dot. */
export default function DietWeekStrip({ days, today, selected, onSelect }: Props) {
  const { color } = useColors();
  return (
    <View style={styles.row}>
      {days.map((day) => {
        const isSelected = isSameDay(day, selected);
        const isToday = isSameDay(day, today);
        return (
          <PressableScale
            key={day.toISOString()}
            feedback="selection"
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={`${format(day, "EEEE d MMMM")}${isToday ? ", today" : ""}`}
            onPress={() => {
              onSelect(day);
            }}
            style={[styles.day, isSelected ? { backgroundColor: color("accent") } : null]}
          >
            <Text variant="caption" weight="700" tone={isSelected ? "onAccent" : "textSecondary"} maxFontSizeMultiplier={1.1}>
              {format(day, "EEE")}
            </Text>
            <Text weight="800" numeric tone={isSelected ? "onAccent" : "text"} maxFontSizeMultiplier={1.4}>
              {format(day, "d")}
            </Text>
            <View style={[styles.dot, isToday && !isSelected ? { backgroundColor: color("text") } : null]} />
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.xs },
  day: { flex: 1, minHeight: 60, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, gap: 1 },
  dot: { width: 4, height: 4, borderRadius: radius.full },
});
