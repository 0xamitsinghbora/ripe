import Nutrients from "@/components/nutrients/Nutrients";
import { useAllMeals, useMealsOfDay, useProfile } from "@/lib/db/hooks";
import { getProfileAdaptation } from "@/lib/nutrition/adaptation";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { useLocalSearchParams } from "expo-router";
import { dayOf } from "@/lib/progress/streaks";
import { formatLocalDate } from "@/lib/units/temporal";
import { dayRollover } from "@/shared/domain";

export default function NutrientsScreen() {
  // `day`: the waking day's local midnight (epoch ms); today when absent.
  const { day } = useLocalSearchParams<{ day?: string }>();

  const profile = useProfile();
  const allMeals = useAllMeals();
  const adaptation = getProfileAdaptation(profile, allMeals);
  const targetDay = day ? Number(day) : dayOf(Date.now(), dayRollover(profile.data));
  const dayMeals = useMealsOfDay(targetDay);

  const { nutrients } = calculateDayTotals(dayMeals);

  const title = formatLocalDate(new Date(targetDay), {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const capitalizedTitle = title.charAt(0).toUpperCase() + title.slice(1);

  return (
    <Nutrients
      nutrients={nutrients}
      title={capitalizedTitle}
      targetOverrides={
        adaptation
          ? {
              protein: [Math.round(adaptation.targets.protein * 0.9), Math.round(adaptation.targets.protein * 1.15)],
              fiber: [Math.round(adaptation.fiberBand.min), Math.round(adaptation.fiberBand.max)],
            }
          : undefined
      }
    />
  );
}
