import React, { useState } from "react";
import { type Href, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import ListSection from "@/components/ui/ListSection";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { useAllMeals, usePlanDay, useRecentPlanDays, useProfile } from "@/lib/db/hooks";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { clearPlanMeal, markPlanMealEaten } from "@/lib/db/repositories/planLogRepository";
import { dayKey, planMealKey, replacePlanMeal, weeklyConsistency } from "@/lib/mealPlan/planDay";
import usePlanDayNutrition from "@/lib/mealPlan/usePlanDayNutrition";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import { haptic } from "@/lib/ui/haptics";
import { gutter, space } from "@/lib/ui/tokens";
import DietMealRow from "./DietMealRow";
import Carousel from "@/components/ui/Carousel";
import HomeMacroSummary from "@/components/home/HomeMacroSummary";
import HomeMicroSummary from "@/components/home/HomeMicroSummary";
import MealSwapModal, { type SwapTarget } from "./MealSwapModal";
import { useTranslation } from "@/lib/i18n";

type Props = {
  plan: DietPlan;
};

const NUTRITION = "/app/(mealPlan)/nutrition" as Href;

/**
 * An active meal plan: today's planned calories, macros, quality, fibre, sugar
 * and sodium as the Home cards (quality opens the full breakdown), then
 * today's meals as one list (tick off or swap each). Regenerate and the shopping list
 * (with budget tips) live in the screen header. Shared by the Diet tab and the
 * meal-plan screen.
 */
export default function DietPlanView({ plan }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useProfile();
  const [swapTarget, setSwapTarget] = useState<SwapTarget | null>(null);

  // Read once per render: a plan left open past midnight moves on with the next one.
  const today = new Date();
  const todayKey = dayKey(today);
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

  const { day, targetMacros, micros } = usePlanDayNutrition(plan, today);
  const planTargets = {
    calories: Math.round(targetMacros.protein * 4 + targetMacros.carbs * 4 + targetMacros.fat * 9),
    protein: targetMacros.protein,
    carbs: targetMacros.carbs,
    fat: targetMacros.fat,
  };
  const marked = consistency.eaten + consistency.skipped > 0;

  // Under "Today's meals": the veg/non-veg day and this week's follow-through.
  const subtitle = [
    ...(plan.vegDay ? [day.kind === "veg" ? t("dietPlan.vegDayToday") : t("dietPlan.meatDayToday")] : []),
    ...(marked ? [t("dietPlan.weekPercent", { percent: consistency.percent })] : []),
  ].join(" · ");

  const keys = day.meals.map((meal, index) => planMealKey(meal, index));
  const eatenCount = keys.filter((key) => statusOf(key) === "eaten").length;

  const eat = (meal: DietPlanMeal, key: string) => {
    try {
      markPlanMealEaten(key, meal);
      haptic.success();
      Toast.show({
        text: t("dietPlan.mealLogged", { name: meal.name }),
        variant: "success",
      });
    } catch {
      Toast.show({ text: t("dietPlan.logFailed"), variant: "error" });
    }
  };

  const chooseSwap = (target: SwapTarget, meal: DietPlanMeal) => {
    saveActiveMealPlan(replacePlanMeal(plan, target.kind, target.index, meal));
    setSwapTarget(null);
    haptic.success();
    Toast.show({
      text: t("dietPlan.swapped", { name: meal.name }),
      variant: "success",
    });
  };

  return (
    <>
      {/* Same cards as Home, for the planned day: calories and macros, then quality, fibre, sugar, sodium. */}
      <View style={styles.bleed}>
        <Carousel showIndicators>
          <HomeMacroSummary
            totalMacros={{ calories: day.totalCalories, ...day.totalMacros }}
            targets={planTargets}
            mode="total"
          />
          <HomeMicroSummary totalMicros={micros} href={NUTRITION} />
        </Carousel>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.flex}>
            <Text variant="title2">{t("dietPlan.todaysMeals")}</Text>
            {subtitle ? (
              <Text variant="subhead" tone="textSecondary">
                {subtitle}
              </Text>
            ) : null}
          </View>
          <Text variant="subhead" tone="textSecondary" numeric>
            {t("dietPlan.mealsEaten", {
              eaten: eatenCount,
              total: day.meals.length,
            })}
          </Text>
        </View>
        <ListSection>
          {day.meals.map((meal, index) => {
            const key = keys[index];
            return (
              <DietMealRow
                key={key}
                meal={meal}
                index={index}
                status={statusOf(key)}
                onEat={() => {
                  eat(meal, key);
                }}
                onUndo={() => {
                  clearPlanMeal(key);
                  haptic.selection();
                }}
                onRecipe={() => {
                  router.push({
                    pathname: "/app/(mealPlan)/recipe",
                    params: { kind: day.kind, index: String(index) },
                  } as unknown as Href);
                }}
                onSwap={() => {
                  setSwapTarget({
                    meal,
                    index,
                    kind: day.kind,
                    mealsPerDay: day.meals.length,
                  });
                }}
              />
            );
          })}
        </ListSection>
      </View>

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
  bleed: {
    marginHorizontal: -gutter,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: space.md,
    paddingHorizontal: space.xs,
  },
  flex: {
    flex: 1,
  },
});
