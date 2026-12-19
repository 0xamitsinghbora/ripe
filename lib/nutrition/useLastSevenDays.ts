import { useMemo } from "react";
import { useProfile, useRecentDaysMeals } from "@/lib/db/hooks";
import { addLocalDays, dayOf } from "@/lib/progress/streaks";
import type { BarDay } from "@/lib/ui/barWeek";
import { formatLocalDate } from "@/lib/units/temporal";
import { dayRollover } from "@/shared/domain";

/** The last seven days of one macro, today last. A day with nothing logged is null, not zero. */
export default function useLastSevenDays(macro: "calories" | "protein") {
  const week = useRecentDaysMeals(7);
  const rollover = dayRollover(useProfile().data);
  return useMemo(() => {
    const today = dayOf(Date.now(), rollover);
    const days: BarDay[] = week.map((meals, i) => {
      const at = addLocalDays(today, i - 6);
      const name = formatLocalDate(at, { weekday: "long" });
      const value = meals.length === 0 ? null : meals.reduce((sum, meal) => sum + (meal.totalMacros?.[macro] ?? 0), 0);
      return { name, letter: name.charAt(0), value };
    });
    const logged = days.flatMap((day) => (day.value === null ? [] : [day.value]));
    const average = logged.length > 0 ? logged.reduce((sum, value) => sum + value, 0) / logged.length : undefined;
    return { days, average, loggedDays: logged.length, todayMeals: week.at(-1) ?? [], weekMeals: week };
  }, [week, rollover, macro]);
}
