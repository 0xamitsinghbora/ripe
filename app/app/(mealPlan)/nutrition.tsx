import { Stack } from "expo-router";
import { ActivityIcon } from "lucide-react-native";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import EmptyMealPlan from "@/components/mealPlan/EmptyMealPlan";
import Nutrients from "@/components/nutrients/Nutrients";
import SafeArea from "@/components/ui/SafeArea";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { ScreenMain } from "@/components/ui/screen/ScreenMain";
import { useAllMeals, useMealPlan, useProfile } from "@/lib/db/hooks";
import { currentAdaptationWeek, getProfileAdaptation } from "@/lib/nutrition/adaptation";
import { microGapsForDay } from "@/lib/mealPlan/proteinGap";
import usePlanDayNutrition from "@/lib/mealPlan/usePlanDayNutrition";
import { space } from "@/lib/ui/tokens";
import type { DietPlan } from "@/shared/plans";

/** Today's plan, nutrient by nutrient: the same screen Home's quality card opens. */
export default function PlanNutrientsScreen() {
  const plan = useMealPlan();

  if (!plan) {
    return (
      <SafeArea edges={["left", "right", "bottom"]} style={styles.screen}>
        <Stack.Screen options={{ title: "Today's meals" }} />
        <EmptyMealPlan icon={ActivityIcon} />
      </SafeArea>
    );
  }
  return <PlanNutrients plan={plan} />;
}

function PlanNutrients({ plan }: { plan: DietPlan }) {
  const profile = useProfile();
  const meals = useAllMeals();
  const adaptation = getProfileAdaptation(profile, meals);
  const { day, targetMacros, nutrients } = usePlanDayNutrition(plan, new Date());
  const fiber = day.nutrition?.fiberTarget ?? adaptation?.fiberBand.min;
  const { protein, carbs, fat } = targetMacros;
  const targets = useMemo(() => ({ protein, carbs, fat, fiber }), [protein, carbs, fat, fiber]);
  // Moved here from the Diet tab, which keeps only what changes the next meal.
  const microGaps = microGapsForDay(plan.dietaryPreference, day.nutrition);
  const currentWeek = currentAdaptationWeek(profile);
  const notes = [
    microGaps.veganB12Target !== undefined
      ? { warning: false, text: `Plant-based plans don't provide natural vitamin B12, include B12-fortified foods or a supplement (~${microGaps.veganB12Target.toFixed(1)} µg / day).` }
      : microGaps.vegB12Gap
        ? {
            text: `Vitamin B12 is ~${microGaps.vegB12Gap.have} µg vs your ${microGaps.vegB12Gap.target} µg target on this budget. Add curd/milk or B12-fortified foods.`,
            warning: true,
          }
        : undefined,
    microGaps.ironGap
      ? {
          text: `Iron is ~${microGaps.ironGap.have} mg vs your ${microGaps.ironGap.target} mg target. Pair roasted chana, greens, or soaked sprouts with lemon/amla or double-fortified salt.`,
          warning: true,
        }
      : undefined,
    plan.adaptationWeek !== undefined && plan.adaptationWeek < currentWeek
      ? { warning: false, text: `Your plan was built for Week ${plan.adaptationWeek}, regenerate when ready to step up to Week ${currentWeek} protein and fibre.` }
      : currentWeek < 4
        ? { warning: false, text: `Week ${currentWeek} gentle ramp: protein, fibre and prebiotics are stepping up gradually alongside water.` }
        : undefined,
    plan.stepFloor ? { warning: false, text: `Walk at least ${plan.stepFloor.toLocaleString()} steps a day` } : undefined,
    plan.weekendBankingApplied ? { warning: false, text: "You eat 150 kcal less Monday to Friday, and 750 kcal more on Saturday" } : undefined,
  ].filter((n) => n !== undefined);
  return (
    <ScreenMain edges={[]}>
      <Stack.Screen options={{ title: "Today's plan" }} />
      <Nutrients
        nutrients={nutrients}
        targets={targets}
        period="day"
        header={
          <View style={styles.notes}>
            {notes.map((note) => (
              <Surface key={note.text} tint={note.warning ? "carbs" : undefined} padding="md">
                <Text variant="subhead">{note.text}</Text>
              </Surface>
            ))}
          </View>
        }
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  notes: { gap: space.sm },
  screen: {
    flex: 1,
    paddingHorizontal: 0,
  },
});
