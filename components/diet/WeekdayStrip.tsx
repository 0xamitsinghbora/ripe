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

/** The plan's seven days as a row of day buttons: today is outlined, the shown day filled. */
export default function WeekdayStrip({ selected, today, vegDays, onSelect }: Props) {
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
            style={[
              styles.day,
              isOn
                ? { backgroundColor: color("text"), borderColor: color("text") }
                : { backgroundColor: color("surface"), borderColor: isToday ? color("text") : color("border") },
            ]}
          >
            <Text variant="subhead" weight="600" style={{ color: isOn ? color("bg") : color("text") }}>
              {t(`meatDays.short.${KEYS[weekday]}`)}
            </Text>
            {vegDays.includes(weekday) ? (
              <View style={[styles.dot, { backgroundColor: isOn ? color("bg") : color("success") }]} />
            ) : null}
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
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: radius.full,
  },
});
