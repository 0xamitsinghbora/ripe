import React, { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { type Href, useRouter } from "expo-router";
import {
  ChevronRightIcon,
  CircleDollarSignIcon,
  DumbbellIcon,
  FlameIcon,
  GlobeIcon,
  InfoIcon,
  LeafIcon,
  RefreshCwIcon,
  SaladIcon,
  ShieldCheckIcon,
  ShoppingBasketIcon,
  TargetIcon,
} from "lucide-react-native";
import Button from "@/components/ui/Button";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { useAllMeals, usePlanDay, useRecentPlanDays, useProfile } from "@/lib/db/hooks";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import {
  clearPlanMeal,
  markPlanMealEaten,
  markPlanMealSkipped,
} from "@/lib/db/repositories/planLogRepository";
import {
  type CulinaryPreference,
  getCulinaryMeta,
  getDietaryPreferenceLabel,
} from "@/lib/mealPlan/labels";
import {
  dayKey,
  planDayFor,
  planMealKey,
  replacePlanMeal,
  weeklyConsistency,
} from "@/lib/mealPlan/planDay";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import { planDayNutrition } from "@/shared/plans/dayNutrition";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import DietConsistency from "./DietConsistency";
import DietMealCard from "./DietMealCard";
import DietPlanNutrition from "./DietPlanNutrition";
import DietPlanSummary from "./DietPlanSummary";
import MealSwapModal, { type SwapTarget } from "./MealSwapModal";
import { useTranslation } from "@/lib/i18n";

type Props = {
  plan: DietPlan;
  onRegenerate: () => void;
};

const SHOPPING = "/app/(mealPlan)/shopping" as Href;

/**
 * An active meal plan: summary card, this week's consistency, today's meals
 * (eat, skip or swap each), shopping list, budget tips, regenerate. Shared by
 * the Diet tab and the meal-plan screen.
 */
export default function DietPlanView({ plan, onRegenerate }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const router = useRouter();
  const profile = useProfile();
  const [swapTarget, setSwapTarget] = useState<SwapTarget | null>(null);

  // Read once per render: a plan left open past midnight moves on with the next one.
  const today = new Date();
  const todayKey = dayKey(today);
  const day = planDayFor(plan, today);
  const todayLog = usePlanDay(todayKey);
  const meals = useAllMeals();
  /** Today's mark; an eaten meal deleted from the log since reads as unmarked. */
  const statusOf = (key: string) => {
    const mark = todayLog[key];
    if (mark?.status !== "eaten" || !mark.mealId) return mark?.status;
    return meals.some((m) => m.id === mark.mealId && m.status !== "deleted") ? "eaten" : undefined;
  };
  const recentDays = useRecentPlanDays();
  const consistency = weeklyConsistency(plan, (key) => recentDays.get(key) ?? {}, today);

  const targetMacros = plan.targetMacros ?? profile.targets;
  const sex = profile.data?.sex;
  const weight = profile.data?.weight;
  // Fortified (+F) staples are an FSSAI standard: offered for Indian plans and users.
  const fortified = plan.culinaryPreference === "indian" || profile.data?.country === "IN";
  // Worked out from today's meals, so a swap or the vegetarian day shows its own numbers.
  const nutrition = useMemo(
    () =>
      planDayNutrition(day.meals, {
        sex,
        weightKg: weight && weight > 0 ? weight : undefined,
        kcal: targetMacros.protein * 4 + targetMacros.carbs * 4 + targetMacros.fat * 9,
        fortified,
      }),
    [day.meals, sex, weight, fortified, targetMacros.protein, targetMacros.carbs, targetMacros.fat]
  );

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
    ...(plan.vegDay && plan.meatDays
      ? [{ label: t("dietPlan.meatDaysTag", { count: plan.meatDays.length }), icon: LeafIcon }]
      : []),
    ...(culinary ? [{ label: culinary.label.replace(" Cuisine", ""), icon: GlobeIcon }] : []),
    { label: allergies, icon: ShieldCheckIcon },
    { label: plan.budgetAnalysis?.budgetTier ?? plan.monthlyBudget ?? "Budget", icon: CircleDollarSignIcon },
  ];

  const eat = (meal: DietPlanMeal, key: string) => {
    try {
      markPlanMealEaten(key, meal);
      haptic.success();
      Toast.show({ text: t("dietPlan.mealLogged", { name: meal.name }), variant: "success" });
    } catch {
      Toast.show({ text: t("dietPlan.logFailed"), variant: "error" });
    }
  };

  const chooseSwap = (target: SwapTarget, meal: DietPlanMeal) => {
    saveActiveMealPlan(replacePlanMeal(plan, target.kind, target.index, meal));
    setSwapTarget(null);
    haptic.success();
    Toast.show({ text: t("dietPlan.swapped", { name: meal.name }), variant: "success" });
  };

  return (
    <>
      <DietPlanSummary
        calories={day.totalCalories}
        monthlyCost={plan.budgetAnalysis?.estimatedMonthlyTotal}
        planMacros={day.totalMacros}
        targetMacros={targetMacros}
        notes={plan.notes}
        tags={tags}
      />

      <DietConsistency consistency={consistency} />

      <View style={styles.section}>
        <View>
          <Text variant="title2">{t("dietPlan.todaysMeals")}</Text>
          {plan.vegDay ? (
            <Text variant="subhead" tone="textSecondary">
              {day.kind === "veg" ? t("dietPlan.vegDayToday") : t("dietPlan.meatDayToday")}
            </Text>
          ) : null}
        </View>
        {day.meals.map((meal, index) => {
          const key = planMealKey(meal, index);
          return (
            <DietMealCard
              key={key}
              meal={meal}
              index={index}
              status={statusOf(key)}
              onEat={() => {
                eat(meal, key);
              }}
              onSkip={() => {
                markPlanMealSkipped(key);
                haptic.selection();
              }}
              onUndo={() => {
                clearPlanMeal(key);
                haptic.selection();
              }}
              onSwap={() => {
                setSwapTarget({ meal, index, kind: day.kind, mealsPerDay: day.meals.length });
              }}
            />
          );
        })}
      </View>

      {/* Model-made plans name foods freely: nothing to show when none has measured nutrients. */}
      {nutrition.coverage > 0 ? <DietPlanNutrition nutrition={nutrition} /> : null}

      <PressableScale
        onPress={() => {
          router.push(SHOPPING);
        }}
        accessibilityRole="button"
      >
        <Surface style={styles.linkRow}>
          <View style={[styles.linkIcon, { backgroundColor: color("fill") }]}>
            <ShoppingBasketIcon size={18} strokeWidth={1.75} color={color("text")} />
          </View>
          <View style={styles.flex}>
            <Text variant="headline">{t("shopping.title")}</Text>
            <Text variant="subhead" tone="textSecondary">
              {t("shopping.linkSubtitle")}
            </Text>
          </View>
          <ChevronRightIcon size={18} color={color("textTertiary")} />
        </Surface>
      </PressableScale>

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

      <MealSwapModal
        plan={plan}
        profile={profile.data}
        target={swapTarget}
        onClose={() => {
          setSwapTarget(null);
        }}
        onChoose={chooseSwap}
      />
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
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  linkIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  flex: {
    flex: 1,
  },
});
