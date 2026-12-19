import { StyleSheet, View } from "react-native";
import { WEEKDAY_NAMES } from "@/components/mealPlan/planOptions";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const DAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"] as const;

type Props = {
  /** Days meat, fish or eggs are eaten (0 = Sunday); undefined is every day. */
  value: number[] | undefined;
  onChange: (days: number[] | undefined) => void;
};

/**
 * Seven day chips for diets that take days off meat (many families skip it
 * on Tuesdays, Thursdays or Saturdays). On the others the plan serves a
 * vegetarian day.
 */
export default function MeatDaysPicker({ value, onChange }: Props) {
  const { color } = useColors();
  const selected = value ?? ALL_DAYS;
  const weekStartsOn = getFirstDayOfWeek();
  const order = ALL_DAYS.map((i) => (i + weekStartsOn) % 7);

  const toggle = (day: number) => {
    haptic.selection();
    const next = toggleInOrder(ALL_DAYS, selected, day);
    // Every day is the same as not choosing; none means a vegetarian plan.
    onChange(next.length === ALL_DAYS.length ? undefined : next);
  };

  const vegDays = 7 - selected.length;

  return (
    <View style={styles.wrap}>
      <Text variant="headline">Days you eat meat, fish or eggs</Text>
      <Text variant="subhead" tone="textSecondary">
        Untick days you keep vegetarian. Your plan serves a vegetarian day on those.
      </Text>
      <View style={styles.row}>
        {order.map((day) => {
          const isOn = selected.includes(day);
          return (
            <PressableScale
              key={day}
              onPress={() => {
                toggle(day);
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isOn }}
              accessibilityLabel={WEEKDAY_NAMES[day]}
              style={[
                styles.chip,
                { backgroundColor: isOn ? color("text") : color("surface") },
              ]}
            >
              <Text variant="subhead" style={[styles.chipText, { color: isOn ? color("bg") : color("textSecondary") }]}>
                {DAY_SHORT[day]}
              </Text>
            </PressableScale>
          );
        })}
      </View>
      <Text variant="caption" tone="textTertiary">
        {selected.length === 0
          ? "No days: your plan will be vegetarian every day."
          : vegDays === 0
            ? "Every day"
            : vegDays === 1 ? `${vegDays} vegetarian day a week` : `${vegDays} vegetarian days a week`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.sm,
    marginTop: space["2xl"],
  },
  row: {
    flexDirection: "row",
    gap: space.xs,
    marginTop: space.xs,
  },
  chip: {
    flex: 1,
    height: 44,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: {
    fontWeight: "600",
  },
});
