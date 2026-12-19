import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import Nutrients from "@/components/nutrients/Nutrients";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { ScreenMain } from "@/components/ui/screen/ScreenMain";
import { useAllMeals, useMealsOfDay, useProfile, useRecentDaysMeals } from "@/lib/db/hooks";
import { getProfileAdaptation } from "@/lib/nutrition/adaptation";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { dayOf } from "@/lib/progress/streaks";
import { formatLocalDate } from "@/lib/units/temporal";
import { dayRollover } from "@/shared/domain";
import { scaleNutrients } from "@/shared/nutrition/nutrientShape";

const AVERAGE = "7-day average";

/** TD-17: a day's nutrients, or the week's average of the days with food logged. */
export default function NutrientsScreen() {
  // `day`: the waking day's local midnight (epoch ms); today when absent.
  const { day } = useLocalSearchParams<{ day?: string }>();
  const profile = useProfile();
  const { targets } = profile;
  const today = dayOf(Date.now(), dayRollover(profile.data));
  const targetDay = day ? Number(day) : today;
  const isToday = targetDay === today;
  const dayLabel = isToday ? "Today" : formatLocalDate(targetDay, { weekday: "short", day: "numeric", month: "short" });
  const [view, setView] = useState(dayLabel);
  const isAverage = view === AVERAGE;

  const fiberBand = getProfileAdaptation(profile, useAllMeals())?.fiberBand.min;
  const dayMeals = useMealsOfDay(targetDay);
  const week = useRecentDaysMeals(7);
  const loggedDays = week.filter((meals) => meals.length > 0).length;
  const nutrients = useMemo(() => {
    if (!isAverage) return calculateDayTotals(dayMeals).nutrients;
    const logged = week.filter((meals) => meals.length > 0);
    return scaleNutrients(calculateDayTotals(logged.flat()).nutrients, 1 / Math.max(1, logged.length));
  }, [isAverage, dayMeals, week]);
  const nutrientTargets = useMemo(
    () => ({ protein: targets.protein, carbs: targets.carbs, fat: targets.fat, fiber: fiberBand }),
    [targets, fiberBand],
  );
  const isEmpty = isAverage ? loggedDays === 0 : dayMeals.length === 0;

  return (
    <ScreenMain edges={[]}>
      <Stack.Screen options={{ title: "Nutrients" }} />
      <Nutrients
        key={view}
        nutrients={nutrients}
        targets={nutrientTargets}
        // One or two days don't say much about a week.
        period={isAverage && loggedDays >= 3 ? "week" : isToday && !isAverage ? "today" : "day"}
        empty={isEmpty ? "Nothing logged yet. Log a meal and its nutrients show up here." : undefined}
        header={<SegmentedControl options={[dayLabel, AVERAGE]} selectedOption={view} onChange={setView} />}
      />
    </ScreenMain>
  );
}
