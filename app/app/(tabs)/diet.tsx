import React from "react";
import { useTabScreenBottomInset } from "@/components/tabs/constants";
import { ScrollView, StyleSheet, View } from "react-native";
import { Href, useRouter } from "expo-router";

import DietEmpty from "@/components/diet/DietEmpty";
import FamilyCookCard from "@/components/family/FamilyCookCard";
import DietPlanView from "@/components/diet/DietPlanView";
import DietPlanSkeleton from "@/components/diet/DietPlanSkeleton";
import PlanGenerationErrorBanner from "@/components/plans/PlanGenerationErrorBanner";
import { usePlanGeneration } from "@/lib/plans/planGeneration";
import SafeArea from "@/components/ui/SafeArea";
import Title from "@/components/ui/Title";
import { useAllMeals, useMealPlan, usePlanDay, useProfile } from "@/lib/db/hooks";
import HomeRecentlyLogged from "@/components/home/HomeRecentlyLogged";
import { dayKey } from "@/lib/mealPlan/planDay";
import { dayOf, wakingDayStart } from "@/lib/progress/streaks";
import { gutter, space } from "@/lib/ui/tokens";
import { getBudgetLabel, getDietaryPreferenceLabel } from "@/lib/mealPlan/labels";
import { DAY_MS } from "@/shared/math";
import { dayRollover } from "@/shared/domain";

const GENERATE = "/app/(mealPlan)/generate" as Href;

export default function DietTabScreen() {
  const bottomInset = useTabScreenBottomInset();
  const router = useRouter();
  const plan = useMealPlan();
  const profile = useProfile();
  const currentData = profile.data;
  // A plan being made shows as its skeleton, in place of the old one.
  const generation = usePlanGeneration("meal");
  const generating = generation.status === "running";

  // What was logged today outside the plan (a photo, a description, a quick
  // add), to open, fix or delete. Plan meals ticked eaten already show above.
  const rollover = dayRollover(currentData);
  const today = dayOf(Date.now(), rollover);
  const planLog = usePlanDay(dayKey(new Date(today)));
  const fromPlan = new Set(Object.values(planLog).flatMap((s) => (s?.mealId ? [s.mealId] : [])));
  const dayStart = wakingDayStart(today, rollover);
  const loggedToday = useAllMeals().filter(
    (m) => m.createdAt >= dayStart && m.createdAt < dayStart + DAY_MS && !fromPlan.has(m.id)
  );

  const openGenerate = () => {
    router.push(GENERATE);
  };

  // Without a plan the screen keeps its own "Diet" title.
  const header = (
    <View style={styles.header}>
      <Title variant="title1" numberOfLines={1} ellipsizeMode="tail" style={styles.headerTitle}>
        Diet
      </Title>
    </View>
  );

  let body: React.ReactNode;

  if (generating) {
    body = <DietPlanSkeleton meals={currentData?.mealsPerDay ?? plan?.days[0]?.meals.length} />;
  } else if (!plan) {
    const diet =
      currentData?.dietaryPreference && currentData.dietaryPreference !== "none"
        ? getDietaryPreferenceLabel(currentData.dietaryPreference)
        : "No preference";
    const allergies =
      currentData?.allergies && currentData.allergies.length > 0 && !currentData.allergies.includes("none")
        ? currentData.allergies.join(", ")
        : "None";

    body = (
      <DietEmpty
        calories={profile.targets.calories}
        diet={diet}
        allergies={allergies}
        budget={getBudgetLabel(currentData?.monthlyBudget)}
        onGenerate={openGenerate}
      />
    );
  } else {
    body = <DietPlanView plan={plan} screenTitle />;
  }

  return (
    // The gutter is on the scroll content, not the screen, so rows like the
    // seasonal drops can scroll out to the screen's edges.
    <SafeArea testID="screen-tabs-diet" edges={["top"]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.scroll, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        {plan || generating ? null : header}
        <PlanGenerationErrorBanner kind="meal" />
        <FamilyCookCard />
        {body}
        <HomeRecentlyLogged
          meals={loggedToday}
          title="Recently logged"
          inset={false}
        />
      </ScrollView>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: gutter,
    gap: space["2xl"],
    paddingBottom: space["3xl"],
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    paddingTop: space.sm,
  },
  headerTitle: {
    flex: 1,
    minWidth: 0,
  },
});
