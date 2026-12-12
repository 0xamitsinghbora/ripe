import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useTranslation } from "@/lib/i18n";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  /** Weekday shown (0 = Sunday). */
  selected: number;
  today: number;
  /** Meat-free weekdays, marked with a dot. */
  vegDays: number[];
  onSelect: (weekday: number) => void;
};

/** Monday first: the week the plan is made in (ISS-065). */
const ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
const KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

/**
 * The plan's seven days, in the same language as Today's week strip: the
 * shown day is a solid disc, today is accent-colored, veg days get a dot.
 */
export default function WeekdayStrip({
  selected,
  today,
  vegDays,
  onSelect,
}: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {ORDER.map((weekday) => {
        const isOn = weekday === selected;
        const isToday = weekday === today;
        return (
          <PressableScale
            key={weekday}
            onPress={() => {
              onSelect(weekday);
            }}
            feedback="selection"
            accessibilityRole="tab"
            accessibilityState={{ selected: isOn }}
            accessibilityLabel={t(`meatDays.long.${KEYS[weekday]}`)}
            style={styles.day}
          >
            <View
              style={[styles.disc, isOn && { backgroundColor: color("text") }]}
            >
              <Text
                variant="subhead"
                weight={isOn || isToday ? "700" : "500"}
                style={{
                  color: isOn
                    ? color("bg")
                    : isToday
                      ? color("accent")
                      : color("textSecondary"),
                }}
              >
                {t(`meatDays.short.${KEYS[weekday]}`)}
              </Text>
            </View>
            <View
              style={[
                styles.dot,
                vegDays.includes(weekday) && {
                  backgroundColor: color("success"),
                },
              ]}
            />
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: space.xs,
  },
  day: {
    flex: 1,
    minHeight: minTouch,
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
  },
  disc: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: radius.full,
  },
});
