import { StyleSheet, View } from "react-native";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { radius, shadowFor } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";
import { WEEKDAY_LETTERS, WEEKDAY_NAMES } from "@/lib/utils/weekdays";
import PressableScale from "./PressableScale";
import Text from "./Text";

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const SIZE = 44;

type Props = {
  /** Picked weekdays (0 = Sunday). */
  value: readonly number[];
  onChange: (days: number[]) => void;
  /** The last day left can't be turned off. */
  needsOne?: boolean;
};

/** The seven days as round chips, in the user's week order. */
export default function DayChips({ value, onChange, needsOne = false }: Props) {
  const { color, scheme } = useColors();
  const first = getFirstDayOfWeek();
  return (
    <View style={styles.row}>
      {ALL_DAYS.map((i) => (i + first) % 7).map((day) => {
        const isOn = value.includes(day);
        return (
          <PressableScale
            key={day}
            feedback="selection"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isOn }}
            accessibilityLabel={WEEKDAY_NAMES[day]}
            onPress={() => {
              if (needsOne && isOn && value.length === 1) return;
              onChange(toggleInOrder(ALL_DAYS, [...value], day));
            }}
            style={[
              styles.chip,
              isOn
                ? { backgroundColor: color("accent") }
                : { backgroundColor: color("surface"), boxShadow: shadowFor("card", scheme) },
            ]}
          >
            <Text weight="700" tone={isOn ? "onAccent" : "text"} maxFontSizeMultiplier={1.3}>
              {WEEKDAY_LETTERS[day]}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between" },
  chip: {
    width: SIZE,
    height: SIZE,
    flexShrink: 1,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
