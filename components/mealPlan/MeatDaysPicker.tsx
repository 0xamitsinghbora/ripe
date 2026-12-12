import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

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
  const { t } = useTranslation();
  const { color } = useColors();
  const selected = value ?? ALL_DAYS;
  const weekStartsOn = getFirstDayOfWeek();
  const order = ALL_DAYS.map((i) => (i + weekStartsOn) % 7);

  const toggle = (day: number) => {
    haptic.selection();
    const next = selected.includes(day) ? selected.filter((d) => d !== day) : [...selected, day];
    // Every day is the same as not choosing; none means a vegetarian plan.
    onChange(next.length === 7 ? undefined : next.sort((a, b) => a - b));
  };

  const vegDays = 7 - selected.length;

  return (
    <View style={styles.wrap}>
      <Text variant="headline">{t("meatDays.title")}</Text>
      <Text variant="subhead" tone="textSecondary">
        {t("meatDays.description")}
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
              accessibilityLabel={t(`meatDays.long.${DAY_KEYS[day]}`)}
              style={[
                styles.chip,
                { backgroundColor: isOn ? color("text") : color("surface") },
              ]}
            >
              <Text variant="subhead" style={[styles.chipText, { color: isOn ? color("bg") : color("textSecondary") }]}>
                {t(`meatDays.short.${DAY_KEYS[day]}`)}
              </Text>
            </PressableScale>
          );
        })}
      </View>
      <Text variant="caption" tone="textTertiary">
        {selected.length === 0
          ? t("meatDays.noneSelected")
          : vegDays === 0
            ? t("meatDays.everyDay")
            : t("meatDays.vegDays", { count: vegDays })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.sm,
    marginTop: space.xl,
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
