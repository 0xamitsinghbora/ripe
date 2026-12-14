import { getMealsBetween } from "@/lib/db/repositories/mealRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { dayOf, isLogged, wakingDayEnd, wakingDayStart } from "@/lib/progress/streaks";
import { dayRollover } from "@/shared/domain";

/** What the widget shows, read straight from MMKV (works in the headless task). */
export type WidgetSnapshot = {
  eaten: number;
  target: number;
  labels: { title: string; over: string; protein: string; scan: string; quick: string; again: string };
};

export function readWidgetSnapshot(now = Date.now()): WidgetSnapshot {
  const { targets, data } = getProfile();
  const rollover = dayRollover(data);
  const today = dayOf(now, rollover);
  const start = wakingDayStart(today, rollover);
  const end = wakingDayEnd(today, rollover);
  const meals = getMealsBetween(start, end).filter(
    (m) => isLogged(m) && dayOf(m.createdAt, rollover) === today,
  );
  const eaten = meals.reduce((sum, m) => sum + (m.totalMacros?.calories ?? 0), 0);
  const protein = meals.reduce((sum, m) => sum + (m.totalMacros?.protein ?? 0), 0);
  const over = Math.round(eaten - targets.calories);
  return {
    eaten,
    target: targets.calories,
    labels: {
      title: over > 0 ? "Over target" : "Calories left",
      over: `${over} kcal over today`,
      protein: `${Math.round(protein)}/${Math.round(targets.protein)} g protein`,
      scan: "Scan",
      quick: "+ kcal",
      again: "Again",
    },
  };
}
