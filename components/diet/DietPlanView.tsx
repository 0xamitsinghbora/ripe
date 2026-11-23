import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  CircleDollarSignIcon,
  DumbbellIcon,
  FlameIcon,
  GlobeIcon,
  InfoIcon,
  RefreshCwIcon,
  SaladIcon,
  ShieldCheckIcon,
  TargetIcon,
} from "lucide-react-native";
import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { useProfile } from "@/lib/db/hooks";
import { logDietPlanMeal } from "@/lib/db/repositories/mealPlanRepository";
import {
  type CulinaryPreference,
  getCulinaryMeta,
  getDietaryPreferenceLabel,
} from "@/lib/mealPlan/regionalDatabases";
import type { DietPlan, DietPlanMeal } from "@/lib/server/types";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import DietMealCard from "./DietMealCard";
import DietPlanSummary from "./DietPlanSummary";
import { useTranslation } from "@/lib/i18n";

type Props = {
  plan: DietPlan;
  onRegenerate: () => void;
};

/**
 * An active meal plan: summary card, meal cards with "Log", budget tips,
 * regenerate. Shared by the Diet tab and the meal-plan screen.
 */
export default function DietPlanView({ plan, onRegenerate }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const profile = useProfile();
  const [logged, setLogged] = useState<Record<string, boolean>>({});

  const goal = plan.goal ?? profile.data?.goal ?? "maintain";
  const goalTag =
    goal === "lose"
      ? { label: t("profile.fatLoss"), icon: FlameIcon }
      : goal === "gain"
        ? { label: t("profile.muscleGain"), icon: DumbbellIcon }
        : { label: t("profile.maintenance"), icon: TargetIcon };

  const culinary = plan.culinaryPreference
    ? getCulinaryMeta(plan.culinaryPreference as CulinaryPreference, profile.data?.country)
    : null;

  const allergies =
    plan.allergies && plan.allergies.length > 0 && !plan.allergies.includes("none")
      ? t("dietPlan.allergyFree", { list: plan.allergies.map((a) => t(`allergy.${a}`)).join(", ") })
      : t("allergy.none");

  const tags = [
    goalTag,
    { label: getDietaryPreferenceLabel(plan.dietaryPreference), icon: SaladIcon },
    ...(culinary ? [{ label: culinary.label.replace(" Cuisine", ""), icon: GlobeIcon }] : []),
    { label: allergies, icon: ShieldCheckIcon },
    { label: plan.budgetAnalysis?.budgetTier ?? plan.monthlyBudget ?? "Budget", icon: CircleDollarSignIcon },
  ];

  const logMeal = (meal: DietPlanMeal, key: string) => {
    try {
      logDietPlanMeal(meal);
      setLogged((prev) => ({ ...prev, [key]: true }));
      haptic.success();
      Toast.show({ text: t("dietPlan.mealLogged", { name: meal.name }), variant: "success" });
    } catch {
      Toast.show({ text: t("dietPlan.logFailed"), variant: "error" });
    }
  };

  return (
    <>
      <DietPlanSummary
        calories={plan.totalCalories}
        monthlyCost={plan.budgetAnalysis?.estimatedMonthlyTotal}
        planMacros={plan.totalMacros}
        targetMacros={plan.targetMacros ?? profile.targets}
        notes={plan.notes}
        tags={tags}
      />

      <View style={styles.section}>
        <Text variant="title2">{t("dietPlan.todaysMeals")}</Text>
        {plan.meals.map((meal, index) => {
          const key = meal.id ?? `meal-${index}`;
          return (
            <DietMealCard
              key={key}
              meal={meal}
              index={index}
              logged={logged[key] ?? false}
              onLog={() => {
                logMeal(meal, key);
              }}
            />
          );
        })}
      </View>

      {plan.budgetAnalysis?.costSavingTips ? (
        <Surface style={styles.section}>
          <View style={styles.inline}>
            <InfoIcon size={18} strokeWidth={1.75} color={color("text")} />
            <Text variant="headline">{t("dietPlan.budgetTips")}</Text>
          </View>
          {plan.budgetAnalysis.costSavingTips.map((tip, idx) => (
            <View key={`tip-${idx}`} style={styles.tip}>
              <View style={[styles.bullet, { backgroundColor: color("textTertiary") }]} />
              <Text variant="subhead" tone="textSecondary" style={styles.flex}>
                {tip}
              </Text>
            </View>
          ))}
        </Surface>
      ) : null}

      <Button variant="secondary" onPress={onRegenerate}>
        <View style={styles.inline}>
          <RefreshCwIcon size={16} color={color("text")} />
          <Text variant="headline">{t("dietPlan.regenerate")}</Text>
        </View>
      </Button>
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.md,
  },
  tip: {
    flexDirection: "row",
    gap: space.md,
    alignItems: "flex-start",
  },
  bullet: {
    width: 5,
    height: 5,
    borderRadius: radius.full,
    marginTop: 8,
  },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  flex: {
    flex: 1,
  },
});
