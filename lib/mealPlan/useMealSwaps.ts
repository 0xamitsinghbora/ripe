import { useEffect, useState } from "react";
import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import type { MealSwapPreference } from "@/shared/api";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import { profileForTravel } from "@/shared/plans/travel";
import { dietOfDay, planDayAt, type PlanDayKind, type PlanDayRef } from "./planDay";
import { mealSwapsFor } from "./planSource";

export type SwapTarget = {
  meal: DietPlanMeal;
  /** Scaled meal displayed on the day list when logged meals rebalance portions. */
  displayMeal?: DietPlanMeal;
  index: number;
  /** The plan day the meal is on. */
  ref: PlanDayRef;
  kind: PlanDayKind;
  mealsPerDay: number;
};

type Found = { state: "loading" } | { state: "error" } | { state: "done"; meals: DietPlanMeal[] };

/** Meals that could take a planned meal's place: same slot and diet, about the same calories. */
export default function useMealSwaps(plan: DietPlan, target: SwapTarget) {
  const { data } = useProfile();
  const [preference, setPreference] = useState<MealSwapPreference>();
  /** Foods offered in earlier rounds, left out of the next. */
  const [offered, setOffered] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [found, setFound] = useState<Found>({ state: "loading" });

  useEffect(() => {
    let isCurrent = true;
    setFound({ state: "loading" });
    const { countryCode, currencySymbol, isIndianRegion } = getUserLocaleInfo();
    const isFast = target.kind === "fasting";
    mealSwapsFor({
      locale: { countryCode, currencySymbol, isIndianRegion },
      // A fast keeps the plan's diet; the server narrows it to fasting foods.
      dietaryPreference: isFast ? (plan.dietaryPreference ?? "none") : dietOfDay(plan, target.kind),
      ...(isFast ? { fast: "fasting" as const } : {}),
      culinaryPreference: plan.culinaryPreference ?? data?.culinaryPreference,
      allergies: (plan.allergies ?? []).filter((a) => a !== "none"),
      monthlyBudget: plan.monthlyBudget ?? "moderate",
      profile: data?.travel?.active ? profileForTravel(data, data.travel) : data,
      meal: target.displayMeal ?? target.meal,
      slotIndex: target.index,
      mealsPerDay: target.mealsPerDay,
      ...(target.ref === "fasting" ? {} : { weekday: target.ref }),
      avoidFoods: [...(data?.dislikedFoods ?? []), ...offered],
      // The day's other meals, so a swap doesn't repeat one of them.
      dayFoods: planDayAt(plan, target.ref)
        .meals.filter((_, i) => i !== target.index)
        .flatMap((m) => m.foods.map((f) => f.name)),
      ...(preference ? { preference } : {}),
    })
      .then((meals) => {
        if (isCurrent) setFound({ state: "done", meals });
      })
      .catch(() => {
        if (isCurrent) setFound({ state: "error" });
      });
    return () => {
      isCurrent = false;
    };
  }, [target, plan, data, offered, attempt, preference]);

  return {
    found,
    preference,
    /** Picking the same one again turns it off. */
    prefer: (next: MealSwapPreference) => {
      setOffered([]);
      setPreference((now) => (now === next ? undefined : next));
    },
    hasOffered: offered.length > 0,
    showOthers: () => {
      if (found.state === "done") setOffered((now) => [...now, ...found.meals.flatMap((m) => m.foods.map((f) => f.name))]);
    },
    startOver: () => {
      setOffered([]);
      setAttempt((n) => n + 1);
    },
  };
}
