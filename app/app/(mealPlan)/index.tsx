import { UtensilsIcon } from "lucide-react-native";
import { ScrollView, StyleSheet } from "react-native";
import DietPlanView from "@/components/diet/DietPlanView";
import DietPlanSkeleton from "@/components/diet/DietPlanSkeleton";
import EmptyMealPlan from "@/components/mealPlan/EmptyMealPlan";
import { usePlanGeneration } from "@/lib/plans/planGeneration";
import SafeArea from "@/components/ui/SafeArea";
import { useMealPlan } from "@/lib/db/hooks";
import { gutter, space } from "@/lib/ui/tokens";

/** The active meal plan (same view as the Diet tab); regenerating opens the preferences flow. */
export default function MealPlanScreen() {
  const plan = useMealPlan();
  const generating = usePlanGeneration("meal").status === "running";

  return (
    <SafeArea edges={["left", "right", "bottom"]} style={styles.screen}>

      {plan || generating ? (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {generating || !plan ? (
            <DietPlanSkeleton meals={plan?.days[0]?.meals.length} />
          ) : (
            <DietPlanView plan={plan} />
          )}
        </ScrollView>
      ) : (
        <EmptyMealPlan icon={UtensilsIcon} replace={false} />
      )}
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 0,
  },
  content: {
    paddingHorizontal: gutter,
    paddingTop: space.md,
    paddingBottom: space["2xl"],
    gap: space.lg,
  },
});
