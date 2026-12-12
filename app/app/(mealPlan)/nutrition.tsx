import { type Href, Stack, useRouter } from "expo-router";
import { ActivityIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Nutrients from "@/components/nutrients/Nutrients";
import EmptyState from "@/components/ui/EmptyState";
import SafeArea from "@/components/ui/SafeArea";
import { useAllMeals, useMealPlan, useProfile } from "@/lib/db/hooks";
import { getProfileAdaptation } from "@/lib/nutrition/adaptation";
import usePlanDayNutrition from "@/lib/mealPlan/usePlanDayNutrition";
import type { DietPlan } from "@/shared/plans";
import { useTranslation } from "@/lib/i18n";
import { gutter } from "@/lib/ui/tokens";

/** Today's plan, nutrient by nutrient: the same screen Home's quality card opens. */
export default function PlanNutrientsScreen() {
  const plan = useMealPlan();
  const { t } = useTranslation();
  const router = useRouter();

  if (!plan) {
    return (
      <SafeArea edges={["left", "right", "bottom"]} style={styles.screen}>
        <Stack.Screen options={{ title: t("dietPlan.todaysMeals") }} />
        <View style={styles.empty}>
          <EmptyState
            icon={ActivityIcon}
            title={t("dietGen.emptyTitle")}
            message={t("dietGen.emptyMsg")}
            actionLabel={t("dietPlan.generate")}
            onAction={() => {
              router.replace("/app/(mealPlan)/generate" as Href);
            }}
          />
        </View>
      </SafeArea>
    );
  }
  return <PlanNutrients plan={plan} />;
}

function PlanNutrients({ plan }: { plan: DietPlan }) {
  const { t } = useTranslation();
  const profile = useProfile();
  const meals = useAllMeals();
  const adaptation = getProfileAdaptation(profile, meals);
  const { day, targetMacros, nutrients } = usePlanDayNutrition(plan, new Date());
  const fiberOverride: [number, number] | undefined = day.nutrition
    ? [day.nutrition.fiberTarget, day.nutrition.fiberMax ?? Math.round(day.nutrition.fiberTarget * 2)]
    : adaptation
      ? [Math.round(adaptation.fiberBand.min), Math.round(adaptation.fiberBand.max)]
      : undefined;
  return (
    <Nutrients
      nutrients={nutrients}
      title={t("dietPlan.todaysMeals")}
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
  empty: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: gutter,
  },
});
