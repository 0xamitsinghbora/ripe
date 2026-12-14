import { Stack } from "expo-router";
import { ActivityIcon } from "lucide-react-native";
import { StyleSheet } from "react-native";
import EmptyMealPlan from "@/components/mealPlan/EmptyMealPlan";
import Nutrients from "@/components/nutrients/Nutrients";
import SafeArea from "@/components/ui/SafeArea";
import { useAllMeals, useMealPlan, useProfile } from "@/lib/db/hooks";
import { currentAdaptationWeek, getProfileAdaptation } from "@/lib/nutrition/adaptation";
import { microGapsForDay } from "@/lib/mealPlan/proteinGap";
import usePlanDayNutrition from "@/lib/mealPlan/usePlanDayNutrition";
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
  const fiberOverride: [number, number] | undefined = day.nutrition
    ? [day.nutrition.fiberTarget, day.nutrition.fiberMax ?? Math.round(day.nutrition.fiberTarget * 2)]
    : adaptation
      ? [Math.round(adaptation.fiberBand.min), Math.round(adaptation.fiberBand.max)]
      : undefined;
  // Moved here from the Diet tab, which keeps only what changes the next meal.
  const microGaps = microGapsForDay(plan.dietaryPreference, day.nutrition);
  const currentWeek = currentAdaptationWeek(profile);
  const notes = [
    microGaps.veganB12Target !== undefined
      ? { text: `Plant-based plans don't provide natural vitamin B12 — include B12-fortified foods or a supplement (~${microGaps.veganB12Target.toFixed(1)} µg / day).` }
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
      ? { text: `Your plan was built for Week ${plan.adaptationWeek} — regenerate when ready to step up to Week ${currentWeek} protein and fibre.` }
      : currentWeek < 4
        ? { text: `Week ${currentWeek} gentle ramp: protein, fibre and prebiotics are stepping up gradually alongside water.` }
        : undefined,
    plan.stepFloor ? { text: `Daily NEAT step floor: ${plan.stepFloor.toLocaleString()} steps` } : undefined,
    plan.weekendBankingApplied ? { text: "Weekend Banking active (-150 kcal Mon–Fri → +750 kcal Sat)" } : undefined,
  ].filter((n) => n !== undefined);
  return (
    <Nutrients
      notes={notes}
      nutrients={nutrients}
      title="Nutrition breakdown"
      targetOverrides={{
        protein: [Math.round(targetMacros.protein * 0.9), Math.round(targetMacros.protein * 1.15)],
        ...(fiberOverride ? { fiber: fiberOverride } : {}),
      }}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 0,
  },
});
