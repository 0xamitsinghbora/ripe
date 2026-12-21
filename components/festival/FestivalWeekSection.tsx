import { StyleSheet, View } from "react-native";
import BarWeek from "@/components/ui/BarWeek";
import Chip from "@/components/ui/Chip";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import { logManualMeal } from "@/lib/meal/logManualMeal";
import { currentSlot, showMealLogged } from "@/lib/meal/mealLogged";
import { festivalWeekDays } from "@/lib/mealPlan/festivalDays";
import { FESTIVAL_FOODS, type FestivalFood } from "@/lib/mealPlan/festivalFoods";
import { space } from "@/lib/ui/tokens";
import { formatLocalDate } from "@/lib/units/temporal";
import { dayFloor } from "@/shared/nutrition/computeCalorieTarget";
import { dayCalorieTarget } from "@/shared/nutrition/dayTargets";
import FestivalCard, { useFestivalWeek } from "./FestivalCard";

/** Food's festival week: the offer with the week it changes, until answered. Its sweets in one tap, also on the day. */
export default function FestivalWeekSection() {
  const week = useFestivalWeek();
  const { targets, data } = useProfile();
  if (!week) return null;

  const days = festivalWeekDays(week.days);
  const bars = days.map((day) => ({
    name: formatLocalDate(day, { weekday: "long" }),
    letter: formatLocalDate(day, { weekday: "narrow" }),
    value: dayCalorieTarget({
      base: targets.calories,
      day,
      adjustments: week.adjustments,
      floor: dayFloor(data, targets.calories),
      weekendBanking: data?.weekendBanking === true,
    }),
  }));

  const add = ({ name, macros }: FestivalFood) => {
    const slot = currentSlot();
    showMealLogged(logManualMeal({ name, mealType: slot, ...macros }), slot);
  };

  return (
    <>
      {week.isOffer ? <FestivalCard week={week} /> : null}
      {week.isOffer && week.adjustments.length > 0 ? (
        <Surface padding="lg" style={styles.week}>
          <Text variant="caption" tone="textSecondary">
            This week, per day
          </Text>
          <BarWeek
            title="Calories a day around the festival"
            days={bars}
            highlightIndex={days.indexOf(week.days[0])}
            target={targets.calories}
          />
        </Surface>
      ) : null}
      <View style={styles.section}>
        <Text variant="title2" accessibilityRole="header">
          Quick add
        </Text>
        <View style={styles.chips}>
          {FESTIVAL_FOODS[week.festival].map((food) => (
            <Chip
              key={food.name}
              label={food.name}
              meta={`${food.macros.calories} kcal · ${food.amount}`}
              accessibilityRole="button"
              accessibilityLabel={`Log ${food.name}, ${food.macros.calories} kcal ${food.amount}`}
              onPress={() => {
                add(food);
              }}
            />
          ))}
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  week: { gap: space.md },
  section: { gap: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
