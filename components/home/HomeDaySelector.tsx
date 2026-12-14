import { Dispatch, SetStateAction } from "react";
import { StyleSheet, View } from "react-native";
import { format } from "date-fns";
import { useDerivedValue } from "react-native-reanimated";
import CircularProgress from "../ui/CircularProgress";
import PressableScale from "../ui/PressableScale";
import SafeArea from "../ui/SafeArea";
import Text from "../ui/Text";
import { Toast } from "../ui/Toast";
import { Macros } from "@/shared/domain";
import { addLocalDays } from "@/lib/progress/streaks";
import { useProfile } from "@/lib/db/hooks";
import useProgress from "@/lib/hooks/reanimated/useProgress";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type DayStatus = "empty" | "under" | "onTarget" | "near" | "over";

type DayData = {
  weekDay: number;
  label: string;
  /** "Wednesday 9", for the long-press explanation. */
  longLabel: string;
  number: string;
  ratio: number;
  calories: number;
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
  onPress: () => void;
  onLongPress?: () => void;
};

function DaySelectorItem({ day, isSelected, isToday, onPress, onLongPress }: DaySelectorItemProps) {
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
          : color("accent");

  const a11yLabel = [
    `${day.label} ${day.number}`,
    isToday ? "Today" : null,
    `${Math.round(day.ratio * 100)}%`,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <PressableScale
      onPress={onPress}
      onLongPress={onLongPress}
      scaleTo={0.96}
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
        {isSelected ? <View style={[styles.disc, { backgroundColor: color("accent") }]} /> : null}
        {day.status === "empty" ? null : (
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
          color={isSelected ? color("onAccent") : undefined}
          tone="text"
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
  /** Today's waking day (local midnight), the strip's last day. */
  today: number;
  selectedDay: number;
  setSelectedDay: Dispatch<SetStateAction<number>>;
  weekTotalMacros: Macros[];
};

/**
 * The last seven days, today on the trailing edge: short weekday, date in a
 * ring showing how the day went. No future days: what's planned is in Diet.
 * A long press says what a day's ring color means, with its numbers.
 */
export default function HomeDaySelector({
  today,
  selectedDay,
  setSelectedDay,
  weekTotalMacros,
}: Props) {
  const { targets } = useProfile();
  const count = weekTotalMacros.length;
  const todayIndex = count - 1;

  const DAY_RING_STATUS_LABELS: Record<DayStatus, string> = {
    empty: "nothing logged",
    under: "under your target",
    onTarget: "on target (within 100 kcal)",
    near: "100–200 kcal over",
    over: "more than 200 kcal over",
  };

  const weekDays: DayData[] = Array.from({ length: count }, (_, index) => {
    const date = new Date(addLocalDays(today, index - todayIndex));
    const calories = weekTotalMacros.at(index)?.calories ?? 0;
    const ratio = targets.calories > 0 ? Math.min(calories / targets.calories, 1) : 0;
    return {
      weekDay: index,
      label: date.toLocaleDateString("en-US", { weekday: "narrow" }),
      longLabel: `${date.toLocaleDateString("en-US", { weekday: "long" })} ${format(date, "d")}`,
      number: format(date, "d"),
      ratio: Number.isFinite(ratio) ? ratio : 0,
      calories,
      status: dayStatus(calories, targets.calories),
    };
  });

  return (
    <SafeArea edges={["left", "right"]} style={styles.row}>
      {weekDays.map((day) => {
        const status = day.status;
        return (
          <DaySelectorItem
            key={`day-${day.weekDay}-${day.number}`}
            day={day}
            isSelected={selectedDay === day.weekDay}
            isToday={day.weekDay === todayIndex}
            onPress={() => {
              if (selectedDay !== day.weekDay) haptic.selection();
              setSelectedDay(day.weekDay);
            }}
            // What the ring's color means, said for that day: "Wednesday 9: 1,520 of 1,891 kcal, under your target".
            onLongPress={() => {
              haptic.selection();
              Toast.show({
                text: `${day.longLabel}: ${Math.round(day.calories).toLocaleString()} of ${Math.round(targets.calories).toLocaleString()} kcal, ${DAY_RING_STATUS_LABELS[status]}`,
              });
            }}
          />
        );
      })}
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  row: {
    flex: 0,
    backgroundColor: "transparent",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: space.xs,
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
