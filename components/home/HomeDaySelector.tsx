import { Dispatch, SetStateAction } from "react";
import { StyleSheet, View } from "react-native";
import { addDays, format, getDay, startOfWeek } from "date-fns";
import { useDerivedValue } from "react-native-reanimated";
import CircularProgress from "../ui/CircularProgress";
import PressableScale from "../ui/PressableScale";
import SafeArea from "../ui/SafeArea";
import Text from "../ui/Text";
import { MacrosType } from "@/lib/db/types";
import { dayOf } from "@/lib/progress/streaks";
import { useProfile } from "@/lib/db/hooks";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import useProgress from "@/lib/hooks/reanimated/useProgress";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

/** `plain`: no ring at all (no calorie target to measure against). */
type DayStatus = "plain" | "empty" | "under" | "onTarget" | "near" | "over";

type DayData = {
  weekDay: number;
  label: string;
  number: string;
  ratio: number;
  status: DayStatus;
};

/**
 * Ring rule: no ring = nothing logged, green = within 100 kcal of goal,
 * amber = 100–199 over, red = 200+ over. Under goal draws a neutral partial ring.
 */
function dayStatus(calories: number, target: number): DayStatus {
  if (calories <= 0) return "empty";
  const diff = calories - target;
  if (Math.abs(diff) <= 100) return "onTarget";
  if (diff > 200) return "over";
  if (diff > 100) return "near";
  return "under";
}

type DaySelectorItemProps = {
  day: DayData;
  isSelected: boolean;
  isToday: boolean;
  isFuture: boolean;
  onPress: () => void;
};

function DaySelectorItem({ day, isSelected, isToday, isFuture, onPress }: DaySelectorItemProps) {
  const { color } = useColors();
  const { t } = useTranslation();
  const progress = useProgress();
  const ringProgress = useDerivedValue(() => day.ratio * progress.value);

  const ringColor =
    day.status === "onTarget"
      ? color("success")
      : day.status === "near"
        ? color("warning")
        : day.status === "over"
          ? color("danger")
          : color("accent");

  const a11yLabel = [
    `${day.label} ${day.number}`,
    isToday ? t("tabs.today") : null,
    day.status === "plain" ? null : `${Math.round(day.ratio * 100)}%`,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.92}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityState={{ selected: isSelected }}
      style={styles.day}
    >
      <Text
        variant="caption"
        tone={isToday ? "accent" : isSelected ? "text" : "textSecondary"}
        style={isSelected || isToday ? styles.bold : null}
      >
        {day.label}
      </Text>
      <View style={styles.circle}>
        {isSelected ? <View style={[styles.disc, { backgroundColor: color("text") }]} /> : null}
        {day.status === "plain" || day.status === "empty" ? null : (
          <CircularProgress
            progress={ringProgress}
            color={ringColor}
            trackColor={color(day.status === "under" ? "accent" : "fill", day.status === "under" ? 0.15 : 1)}
            strokeWidth={2.5}
            size={38}
          />
        )}
        <Text
          variant="subhead"
          color={isSelected ? color("bg") : undefined}
          tone={isFuture ? "textTertiary" : "text"}
          numeric
          style={[styles.number, (isSelected || isToday) && styles.bold]}
        >
          {day.number}
        </Text>
      </View>
    </PressableScale>
  );
}

type Props = {
  selectedDay: number;
  setSelectedDay: Dispatch<SetStateAction<number>>;
  weekTotalMacros: MacrosType[];
  /** No calorie rings (behind a safety gate): every day reads as plain. */
  hideRings?: boolean;
};

/** Week strip: short weekday, date in a ring showing how the day went. */
export default function HomeDaySelector({ selectedDay, setSelectedDay, weekTotalMacros, hideRings = false }: Props) {
  const { language } = useTranslation();
  const { targets, data } = useProfile();
  const weekStartsOn = getFirstDayOfWeek();
  const activeDay = new Date(dayOf(Date.now(), data?.dayRolloverMinutes ?? 0));

  const start = startOfWeek(activeDay, { weekStartsOn });
  const todayIndex = (getDay(activeDay) - weekStartsOn + 7) % 7;

  const weekDays: DayData[] = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(start, index);
    const calories = weekTotalMacros.at(index)?.calories ?? 0;
    const ratio = targets.calories > 0 ? Math.min(calories / targets.calories, 1) : 0;
    return {
      weekDay: index,
      label: date.toLocaleDateString(language, { weekday: "short" }),
      number: format(date, "d"),
      ratio: Number.isFinite(ratio) ? ratio : 0,
      status: hideRings ? "plain" : dayStatus(calories, targets.calories),
    };
  });

  return (
    <SafeArea edges={["left", "right"]} style={styles.row}>
      {weekDays.map((day) => (
        <DaySelectorItem
          key={`day-${day.weekDay}-${day.number}`}
          day={day}
          isSelected={selectedDay === day.weekDay}
          isToday={day.weekDay === todayIndex}
          isFuture={day.weekDay > todayIndex}
          onPress={() => {
            if (selectedDay !== day.weekDay) haptic.selection();
            setSelectedDay(day.weekDay);
          }}
        />
      ))}
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  row: {
    flex: 0,
    backgroundColor: "transparent",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: space.sm,
  },
  day: {
    flex: 1,
    maxWidth: 48,
    minHeight: minTouch,
    alignItems: "center",
    gap: space.xs,
    paddingVertical: space.xs,
  },
  circle: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  /** The selected day: a solid disc, inset so a ring can still circle it. */
  disc: {
    position: "absolute",
    width: 32,
    height: 32,
    borderRadius: radius.full,
  },
  number: {
    position: "absolute",
  },
  bold: {
    fontWeight: "600",
  },
});
