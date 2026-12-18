import { PlusIcon } from "lucide-react-native";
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
import { continuousCurve, minTouch, radius, space } from "@/lib/ui/tokens";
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

const DAY_RING_STATUS_LABELS: Record<DayStatus, string> = {
  empty: "nothing logged",
  under: "under your target",
  onTarget: "on target (within 100 kcal)",
  near: "100–200 kcal over",
  over: "more than 200 kcal over",
};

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
    DAY_RING_STATUS_LABELS[day.status],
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
        weight={isSelected || isToday ? "600" : "500"}
        tone={isSelected ? "accent" : isToday ? "text" : "textTertiary"}
      >
        {day.label}
      </Text>
      <View style={styles.circle}>
        {isSelected ? <View style={[styles.disc, { backgroundColor: color("accent") }]} /> : null}
        {day.status === "empty" ? null : (
          <CircularProgress
            progress={ringProgress}
            color={ringColor}
            trackColor={color(day.status === "under" ? "accent" : "fill", day.status === "under" ? 0.16 : 1)}
            strokeWidth={2.5}
            size={34}
          />
        )}
        <Text
          variant="subhead"
          weight={isSelected || isToday ? "700" : "500"}
          color={isSelected ? color("onAccent") : undefined}
          tone="text"
          numeric
          style={styles.number}
        >
          {day.number}
        </Text>
        {/* Over the goal: a "+" badge, so the ring's colour isn't the only sign. */}
        {day.status === "near" || day.status === "over" ? (
          <View style={[styles.overBadge, { backgroundColor: ringColor, borderColor: color("surface") }]}>
            <PlusIcon size={8} strokeWidth={3.5} color={color("onAccent")} />
          </View>
        ) : null}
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
 * Compact 7-day strip, today on the trailing edge: short weekday, date in a
 * ring showing how the day went. Long press explains the day's ring numbers.
 */
export default function HomeDaySelector({
  today,
  selectedDay,
  setSelectedDay,
  weekTotalMacros,
}: Props) {
  const { color, scheme } = useColors();
  const { targets } = useProfile();
  const count = weekTotalMacros.length;
  const todayIndex = count - 1;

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
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      <View
        style={[
          styles.strip,
          continuousCurve,
          {
            backgroundColor: color("surface"),
            borderColor: scheme === "dark" ? color("border", 0.6) : color("border"),
          },
        ]}
      >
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
              onLongPress={() => {
                haptic.selection();
                Toast.show({
                  text: `${day.longLabel}: ${Math.round(day.calories).toLocaleString()} of ${Math.round(targets.calories).toLocaleString()} kcal, ${DAY_RING_STATUS_LABELS[status]}`,
                });
              }}
            />
          );
        })}
      </View>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 0,
    backgroundColor: "transparent",
  },
  strip: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.xs,
    paddingVertical: space.xs,
  },
  day: {
    flex: 1,
    maxWidth: 48,
    minHeight: minTouch,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingVertical: 2,
  },
  circle: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  /** The selected day: a solid disc, inset so a ring can still circle it. */
  disc: {
    position: "absolute",
    width: 28,
    height: 28,
    borderRadius: radius.full,
  },
  number: {
    position: "absolute",
  },
  overBadge: {
    position: "absolute",
    top: -space.xs,
    end: -space.xs,
    width: 14,
    height: 14,
    borderRadius: radius.full,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
