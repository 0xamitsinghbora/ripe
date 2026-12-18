import React from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { ChevronRightIcon, CalendarDaysIcon } from "lucide-react-native";
import type { DietPlanMeal } from "@/shared/plans";

import Text from "../ui/Text";
import PressableScale from "../ui/PressableScale";
import SafeArea from "../ui/SafeArea";
import { useMealPlan, useMealsOfDay, usePlanDay, useProfile } from "@/lib/db/hooks";
import { dayKey, nextPlanMealIndex, planDayFor, planMealKey } from "@/lib/mealPlan/planDay";
import { dayOf } from "@/lib/progress/streaks";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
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

type Props = {
  /** Apply screen horizontal padding directly (true by default for standalone callers). */
  inset?: boolean;
};

/** No plan yet: vibrant Diet-pillar bento card prompting the user to build a meal plan. */
export default function HomeMealPlanCard({ inset = true }: Props) {
  const { color, scheme } = useColors();
  const router = useRouter();
  const plan = useMealPlan();
  if (plan) return null;

  const fg = scheme === "dark" ? color("onAccent") : color("onColor");
  const fgMuted = scheme === "dark" ? color("onAccent", 0.78) : color("white", 0.86);
  const badgeBg = scheme === "dark" ? color("onAccent", 0.14) : color("white", 0.2);

  const openGenerate = () => {
    router.push("/app/(mealPlan)/generate");
  };

  const card = (
    <PressableScale
      feedback="light"
      accessibilityRole="button"
      accessibilityLabel="Create my plan"
      onPress={openGenerate}
      style={[
        styles.bentoCard,
        continuousCurve,
        { backgroundColor: color("diet") },
      ]}
    >
      <View style={styles.topRow}>
        <View style={[styles.iconTile, continuousCurve, { backgroundColor: badgeBg }]}>
          <CalendarDaysIcon size={18} strokeWidth={2.2} color={fg} />
        </View>
        <Text variant="overline" color={fgMuted} style={styles.overline}>
          Diet plan
        </Text>
        <View style={[styles.chevronBadge, { backgroundColor: badgeBg }]}>
          <ChevronRightIcon size={16} strokeWidth={2.4} color={fg} />
        </View>
      </View>
      <View style={styles.copy}>
        <Text variant="headline" weight="700" color={fg} numberOfLines={1}>
          Create your meal plan
        </Text>
        <Text variant="subhead" color={fgMuted} numberOfLines={2}>
          Home-style meals tuned to your calories and protein. Takes a minute.
        </Text>
      </View>
    </PressableScale>
  );

  if (!inset) return card;

  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      {card}
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 0,
    backgroundColor: "transparent",
  },
  bentoCard: {
    padding: space.lg,
    borderRadius: radius.lg,
    gap: space.md,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  overline: {
    flex: 1,
  },
  chevronBadge: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: {
    gap: 3,
  },
});
