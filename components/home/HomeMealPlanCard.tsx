import React from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { ChevronRightIcon, CalendarDaysIcon } from "lucide-react-native";
import type { DietPlanMeal } from "@/shared/plans";

import Surface from "../ui/Surface";
import Text from "../ui/Text";
import PressableScale from "../ui/PressableScale";
import SafeArea from "../ui/SafeArea";
import { useMealPlan, useMealsOfDay, usePlanDay, useProfile } from "@/lib/db/hooks";
import { dayKey, nextPlanMealIndex, planDayFor, planMealKey } from "@/lib/mealPlan/planDay";
import { dayOf } from "@/lib/progress/streaks";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import planMealLabel from "@/lib/mealPlan/planMealLabel";
import { dayRollover } from "@/shared/domain";

export type NextPlanMeal = {
  meal: DietPlanMeal;
  key: string;
  slot: string;
};

/**
 * The first of the day's planned meals not yet eaten, skipped, or logged some
 * other way (a lunch logged by photo covers the planned lunch). Null without a
 * plan or once the day's plan is done.
 */
export function useNextPlanMeal(date: Date): NextPlanMeal | null {
  const plan = useMealPlan();
  const rollover = dayRollover(useProfile().data);
  const dayLog = usePlanDay(dayKey(date));
  const loggedOnDay = useMealsOfDay(dayOf(date.getTime(), rollover));
  if (!plan) return null;
  const day = planDayFor(plan, date);
  const index = nextPlanMealIndex(day.meals, dayLog, loggedOnDay);
  if (index < 0) return null;
  const meal = day.meals[index];
  return { meal, key: planMealKey(meal, index), slot: planMealLabel(meal, index, rollover) };
}

/** No plan yet: the next thing a new user should do, so it goes straight to making one. */
export default function HomeMealPlanCard() {
  const { color } = useColors();
  const router = useRouter();
  const plan = useMealPlan();
  if (plan) return null;

  const openGenerate = () => {
    router.push("/app/(mealPlan)/generate");
  };
  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      <PressableScale
        feedback="light"
        accessibilityRole="button"
        accessibilityLabel="Create my plan"
        onPress={openGenerate}
      >
        <Surface style={styles.bannerCard}>
          <View style={styles.bannerContent}>
            {/* A plan is a week of meals: say so, rather than the generic "AI" sparkle. */}
            <View style={[styles.iconTile, { backgroundColor: color("accentSoft") }]}>
              <CalendarDaysIcon size={20} strokeWidth={2} color={color("accent")} />
            </View>
            <View style={styles.titleTextWrap}>
              <Text variant="headline">Create your meal plan</Text>
              <Text variant="subhead" tone="textSecondary" style={styles.bannerSub}>
                Home-style meals that hit your calories and protein, in your budget. Takes a minute.
              </Text>
            </View>
            <ChevronRightIcon size={18} color={color("textTertiary")} />
          </View>
        </Surface>
      </PressableScale>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  safeArea: {
    flex: 0,
    backgroundColor: "transparent",
  },
  titleTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  bannerCard: {
    padding: space.lg,
    borderRadius: radius.lg,
  },
  bannerContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  bannerSub: {
    marginTop: 2,
  },
});
