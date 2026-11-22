import { Dispatch, SetStateAction } from "react";
import { StyleSheet, View } from "react-native";
import { addDays, format, getDay, startOfWeek } from "date-fns";
import { useDerivedValue } from "react-native-reanimated";
import CircularProgress from "../ui/CircularProgress";
import PressableScale from "../ui/PressableScale";
import SafeArea from "../ui/SafeArea";
import Text from "../ui/Text";
import { MacrosType } from "@/lib/db/types";
import { useProfile } from "@/lib/db/hooks";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import useProgress from "@/lib/hooks/reanimated/useProgress";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

type DayStatus = "empty" | "under" | "onTarget" | "near" | "over";

type DayData = {
  weekDay: number;
  label: string;
  number: string;
  ratio: number;
  status: DayStatus;
};

/**
 * Cal AI ring rule: dotted = nothing logged, green = within 100 kcal of goal,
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
  onPress: () => void;
};

function DaySelectorItem({ day, isSelected, isToday, onPress }: DaySelectorItemProps) {
  const { color } = useColors();
  const progress = useProgress();
  const ringProgress = useDerivedValue(() => day.ratio * progress.value);

  const ringColor =
    day.status === "onTarget"
      ? color("success")
      : day.status === "near"
        ? color("warning")
        : day.status === "over"
          ? color("danger")
          : color("text");

  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.92}
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      style={[styles.day, isSelected && { backgroundColor: color("surface") }]}
    >
      <Text
        variant="caption"
        tone={isSelected || isToday ? "text" : "textSecondary"}
        style={isSelected ? styles.bold : null}
      >
        {day.label}
      </Text>
      <View style={styles.circle}>
        {day.status === "empty" ? (
          <View style={[styles.dashed, { borderColor: color("textTertiary") }]} />
        ) : (
          <CircularProgress
            progress={ringProgress}
            color={ringColor}
            trackColor={color("fill")}
            strokeWidth={2.5}
            size={34}
          />
        )}
        <Text variant="caption" numeric style={[styles.number, isSelected && styles.bold]}>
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
};

/** Week strip: short weekday, date in a ring showing how the day went. */
export default function HomeDaySelector({ selectedDay, setSelectedDay, weekTotalMacros }: Props) {
  const { language } = useTranslation();
  const { targets } = useProfile();
  const weekStartsOn = getFirstDayOfWeek();

  const start = startOfWeek(new Date(), { weekStartsOn });
  const todayIndex = (getDay(new Date()) - weekStartsOn + 7) % 7;

  const weekDays: DayData[] = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(start, index);
    const calories = weekTotalMacros.at(index)?.calories ?? 0;
    const ratio = targets.calories > 0 ? Math.min(calories / targets.calories, 1) : 0;
    return {
      weekDay: index,
      label: date.toLocaleDateString(language, { weekday: "short" }),
      number: format(date, "d"),
      ratio: Number.isFinite(ratio) ? ratio : 0,
      status: dayStatus(calories, targets.calories),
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
    paddingBottom: space.lg,
  },
  day: {
    flex: 1,
    maxWidth: 48,
    alignItems: "center",
    gap: space.xs,
    paddingVertical: space.sm,
    borderRadius: radius.md,
  },
  circle: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  dashed: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 17,
    borderWidth: 1.5,
    borderStyle: "dashed",
  },
  number: {
    position: "absolute",
  },
  bold: {
    fontWeight: "700",
  },
});
