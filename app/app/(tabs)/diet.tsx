import React, { useMemo } from "react";
import { useTabScreenBottomInset } from "@/components/tabs/constants";
import { ScrollView, StyleSheet } from "react-native";
import { useRouter } from "expo-router";

import DietEmpty from "@/components/diet/DietEmpty";
import FestivalWeekSection from "@/components/festival/FestivalWeekSection";
import FamilyCookCard from "@/components/family/FamilyCookCard";
import DietPlanView from "@/components/diet/DietPlanView";
import DietPlanMaking from "@/components/diet/DietPlanMaking";
import PlanGenerationErrorBanner from "@/components/plans/PlanGenerationErrorBanner";
import { usePlanGeneration } from "@/lib/plans/planGeneration";
import SafeArea from "@/components/ui/SafeArea";
import Title from "@/components/ui/Title";
import { useAllMeals, useMealPlan, usePlanDay, useProfile } from "@/lib/db/hooks";
import HomeRecentlyLogged from "@/components/home/HomeRecentlyLogged";
import { dayKey } from "@/lib/mealPlan/planDay";
import { dayOf, wakingDayStart } from "@/lib/progress/streaks";
import { gutter, space } from "@/lib/ui/tokens";
import { DAY_MS } from "@/shared/math";
import { dayRollover } from "@/shared/domain";

export default function DietTabScreen() {
  const bottomInset = useTabScreenBottomInset();
  const router = useRouter();
  const plan = useMealPlan();
  const profile = useProfile();
  const currentData = profile.data;
  // A plan being made shows its steps, in place of the old one.
  const isMaking = usePlanGeneration("meal").status === "running";

  // What was logged today outside the plan (a photo, a description, a quick
  // add), to open, fix or delete. Plan meals ticked eaten already show above.
  const rollover = dayRollover(currentData);
  const allMeals = useAllMeals();
  const today = dayOf(Date.now(), rollover);
  const planLog = usePlanDay(dayKey(new Date(today)));
  const dayStart = wakingDayStart(today, rollover);
  const loggedToday = useMemo(() => {
    const fromPlan = new Set(Object.values(planLog).flatMap((s) => (s?.mealId ? [s.mealId] : [])));
    return allMeals.filter(
      (m) => m.createdAt >= dayStart && m.createdAt < dayStart + DAY_MS && !fromPlan.has(m.id)
    );
  }, [allMeals, planLog, dayStart]);

  let body: React.ReactNode;
  if (isMaking) {
    body = <DietPlanMaking />;
  } else if (plan) {
    body = <DietPlanView plan={plan} screenTitle />;
  } else {
    body = (
      <DietEmpty
        calories={profile.targets.calories}
        onMake={() => {
          router.push("/app/(mealPlan)/generate");
        }}
      />
    );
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
        {plan || isMaking ? null : <Title size="screen">Food</Title>}
        <PlanGenerationErrorBanner kind="meal" />
        <FamilyCookCard />
        {body}
        {isMaking ? null : <FestivalWeekSection />}
        {isMaking ? null : <HomeRecentlyLogged meals={loggedToday} title="Eaten today" />}
      </ScrollView>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: gutter,
    gap: space["2xl"],
    paddingTop: space.sm,
  },
});
