import { Dispatch, SetStateAction } from "react";
import { StyleSheet, View } from "react-native";
import { addDays, format, getDay, startOfWeek } from "date-fns";
import { enUS } from "date-fns/locale";
import Text from "../ui/Text";
import getColor from "@/lib/ui/getColor";
import CircularProgress from "../ui/CircularProgress";
import { useDerivedValue } from "react-native-reanimated";
import getShadow from "@/lib/ui/getShadow";
import Button from "../ui/Button";
import macrosToKcal from "@/lib/utils/macrosToKcal";
import calcRatio from "@/lib/utils/calcRatio";
import SafeArea from "../ui/SafeArea";
import { MacrosType } from "@/lib/db/types";
import { useProfile } from "@/lib/db/hooks";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import useProgress from "@/lib/hooks/reanimated/useProgress";

type DayData = {
  weekDay: number;
  letter: string;
  number: string;
  carbsRatio: number;
  proteinRatio: number;
  fatRatio: number;
};

type DaySelectorItemProps = {
  day: DayData;
  isSelected: boolean;
  isToday: boolean;
  onPress: () => void;
};

function DaySelectorItem({
  day,
  isSelected,
  isToday,
  onPress,
}: DaySelectorItemProps) {
  const progress = useProgress();
  const progressCarbs = useDerivedValue(() => day.carbsRatio * progress.value);
  const progressProtein = useDerivedValue(
    () => day.proteinRatio * progress.value
  );
  const progressFat = useDerivedValue(() => day.fatRatio * progress.value);

  return (
    <Button
      variant="base"
      size="base"
      style={[
        styles.dayContainer,
        {
          backgroundColor: isSelected
            ? getColor("background")
            : isToday
              ? getColor("background", 0.6)
              : "transparent",
        },
        isSelected && getShadow("md"),
        isSelected && {
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: getColor("secondary"),
        },
      ]}
      onPress={onPress}
    >
      <Text size="14" weight="600">
        {day.letter}
      </Text>
      <View style={styles.dayProgressContainer}>
        <Text size="12" weight="600" style={styles.dayNumberText}>
          {day.number}
        </Text>
        <CircularProgress
          progress={[progressCarbs, progressProtein, progressFat]}
          color={[getColor("carb"), getColor("protein"), getColor("fat")]}
          trackColor={getColor("mutedForeground", 0.2)}
          strokeWidth={3}
        />
      </View>
    </Button>
  );
}

type Props = {
  selectedDay: number;
  setSelectedDay: Dispatch<SetStateAction<number>>;
  weekTotalMacros: MacrosType[];
};

export default function HomeDaySelector({
  selectedDay,
  setSelectedDay,
  weekTotalMacros,
}: Props) {
  const { targets } = useProfile();
  const weekStartsOn = getFirstDayOfWeek();

  const start = startOfWeek(new Date(), { weekStartsOn });
  const todayIndex = (getDay(new Date()) - weekStartsOn + 7) % 7;

  const weekDays: DayData[] = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(start, index);
    const calories = Math.max(
      targets.calories,
      macrosToKcal(weekTotalMacros.at(index) ?? {})
    );
    const carbsRatio = calcRatio(
      macrosToKcal({ carbs: weekTotalMacros.at(index)?.carbs }),
      calories
    );
    const proteinRatio = calcRatio(
      macrosToKcal({ protein: weekTotalMacros.at(index)?.protein }),
      calories
    );
    const fatRatio = calcRatio(
      macrosToKcal({ fat: weekTotalMacros.at(index)?.fat }),
      calories
    );

    return {
      weekDay: index,
      letter: format(date, "EEEEE").toUpperCase(),
      number: format(date, "dd"),
      carbsRatio: isNaN(carbsRatio) ? 0 : carbsRatio,
      proteinRatio: isNaN(proteinRatio) ? 0 : proteinRatio,
      fatRatio: isNaN(fatRatio) ? 0 : fatRatio,
    };
  });

  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      {weekDays.map((day) => (
        <DaySelectorItem
          key={`day-${day.weekDay}-${day.number}`}
          day={day}
          isSelected={selectedDay === day.weekDay}
          isToday={day.weekDay === todayIndex}
          onPress={() => {
            setSelectedDay(day.weekDay);
          }}
        />
      ))}
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 0,
    backgroundColor: "transparent",
    flexDirection: "row",
    gap: 4,
    paddingBottom: 16,
    justifyContent: "space-between",
  },
  dayContainer: {
    alignItems: "center",
    gap: 6,
    flex: 1,
    paddingVertical: 8,
    borderRadius: 999,
    maxWidth: 48,
  },
  dayProgressContainer: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  dayNumberText: {
    position: "absolute",
  },
});
