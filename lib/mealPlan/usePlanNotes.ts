import { useAllMeals, useProfile } from "@/lib/db/hooks";
import { currentAdaptationWeek, getProfileAdaptation } from "@/lib/nutrition/adaptation";
import type { DietPlan } from "@/shared/plans";
import { microGapsForDay } from "./proteinGap";
import usePlanDayNutrition from "./usePlanDayNutrition";
import { formatNumber } from "@/shared/math";

type PlanNote = { text: string; isWarning: boolean };

/** Today's planned nutrients with their goals, and what to know about the plan. */
export default function usePlanNotes(plan: DietPlan) {
  const profile = useProfile();
  const adaptation = getProfileAdaptation(profile, useAllMeals());
  const { day, targetMacros, nutrients } = usePlanDayNutrition(plan, new Date());
  const fiber = day.nutrition?.fiberTarget ?? adaptation?.fiberBand.min;
  const gaps = microGapsForDay(plan.dietaryPreference, day.nutrition);
  const week = currentAdaptationWeek(profile);

  const notes: PlanNote[] = [];
  if (gaps.veganB12Target !== undefined) {
    notes.push({
      isWarning: false,
      text: `Plants have no vitamin B12. Have B12-fortified food or a supplement, about ${gaps.veganB12Target.toFixed(1)} µg a day.`,
    });
  } else if (gaps.vegB12Gap) {
    notes.push({
      isWarning: true,
      text: `Vitamin B12 is about ${gaps.vegB12Gap.have} µg of your ${gaps.vegB12Gap.target} µg goal. Add curd, milk or B12-fortified food.`,
    });
  }
  if (gaps.ironGap) {
    notes.push({
      isWarning: true,
      text: `Iron is about ${gaps.ironGap.have} mg of your ${gaps.ironGap.target} mg goal. Have roasted chana, greens or sprouts with lemon or amla.`,
    });
  }
  if (plan.adaptationWeek !== undefined && plan.adaptationWeek < week) {
    notes.push({
      isWarning: false,
      text: `This plan was made for week ${plan.adaptationWeek}. Make a new one for the protein and fibre of week ${week}.`,
    });
  } else if (week < 4) {
    notes.push({ isWarning: false, text: `Week ${week}: protein and fibre go up a little at a time. Drink water with them.` });
  }
  if (plan.stepFloor) {
    const isDeskRamp = week < 4 && profile.data?.dailyMovement === "desk" && plan.stepFloor >= 8500;
    const rampStart = week === 1 ? 6500 : week === 2 ? 7500 : 8500;
    const stepText =
      isDeskRamp && rampStart < plan.stepFloor
        ? `Aim for ${formatNumber(rampStart)} steps a day this week, building up to ${formatNumber(plan.stepFloor)}.`
        : `Walk at least ${formatNumber(plan.stepFloor)} steps a day.`;
    notes.push({ isWarning: false, text: stepText });
  }

  return { notes, nutrients, targets: { ...targetMacros, fiber }, fiberGoal: fiber };
}
