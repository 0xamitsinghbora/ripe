import Nutrients from "@/components/nutrients/Nutrients";
import { useAllMeals, useProfile, useWeekMeals } from "@/lib/db/hooks";
import { getProfileAdaptation } from "@/lib/nutrition/adaptation";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { useLocalSearchParams } from "expo-router";
import { addDays, startOfWeek } from "date-fns";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { formatLocalDate } from "@/lib/units/temporal";

export default function NutrientsScreen() {
  const { dayIndex } = useLocalSearchParams<{ dayIndex: string }>();

  const profile = useProfile();
  const allMeals = useAllMeals();
  const adaptation = getProfileAdaptation(profile, allMeals);
  const weekMeals = useWeekMeals();

  const index = dayIndex ? parseInt(dayIndex, 10) : 0;
  const dayMeals = weekMeals.at(index) ?? [];

  const { nutrients } = calculateDayTotals(dayMeals);

  const today = new Date();
  const weekStartsOn = getFirstDayOfWeek();
  const startOfCurrentWeek = startOfWeek(today, { weekStartsOn });
  const targetDate = addDays(startOfCurrentWeek, index);
  const title = formatLocalDate(targetDate, {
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
