import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import MacroTrend from "@/components/nutrition/MacroTrend";
import MealShareRow from "@/components/nutrition/MealShareRow";
import ListSection from "@/components/ui/ListSection";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { useProfile } from "@/lib/db/hooks";
import useLastSevenDays from "@/lib/nutrition/useLastSevenDays";
import { calorieWeekNote } from "@/lib/progress/calorieWeekNote";
import { dayRollover } from "@/shared/domain";

/** TD-15: the week's calories against the target, and what today is made of. */
export default function CaloriesScreen() {
  const router = useRouter();
  const { targets, data } = useProfile();
  const week = useLastSevenDays("calories");
  const biggest = Math.max(1, ...week.todayMeals.map((meal) => meal.totalMacros?.calories ?? 0));

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          <MacroTrend
            macro="calories"
            title="Calories"
            unit="kcal"
            target={targets.calories}
            week={week}
            note={calorieWeekNote(week.days, targets.calories)}
          />
          {week.todayMeals.length > 0 ? (
            <ListSection title="Today by meal">
              {week.todayMeals.map((meal) => (
                <MealShareRow
                  key={meal.id}
                  meal={meal}
                  ratio={(meal.totalMacros?.calories ?? 0) / biggest}
                  rollover={dayRollover(data)}
                  onPress={() => {
                    router.push({ pathname: "/app/(meal)/meal", params: { mealId: meal.id } });
                  }}
                />
              ))}
            </ListSection>
          ) : null}
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
});
