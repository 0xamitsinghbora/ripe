import { addLocalDays } from "@/lib/progress/streaks";
import type { DayAdjustment } from "@/shared/nutrition/dayTargets";
import { FESTIVALS, type Festival } from "@/shared/nutrition/festivals";

/** Days saved up before a festival, as `festivalBanking` does it. */
const DAYS_BEFORE = 4;

/** The seven days to draw around a festival: the days that save for it, then the festival itself. */
export function festivalWeekDays(festivalDays: readonly number[]): number[] {
  const from = addLocalDays(Math.min(...festivalDays), -DAYS_BEFORE);
  return Array.from({ length: 7 }, (_, i) => addLocalDays(from, i));
}

/** The festival the plan made room for that falls on this day. Null on the days before and after it. */
export function festivalOnDay(
  adjustments: readonly DayAdjustment[],
  day: number,
): { key: string; festival: Festival; days: number[]; adjustments: DayAdjustment[] } | null {
  const key = adjustments.find((a) => a.reason === "festival_day" && a.day === day)?.id;
  const festival = FESTIVALS.find((f) => key?.startsWith(`${f}:`));
  if (!key || !festival) return null;
  const own = adjustments.filter((a) => a.id === key && a.reason !== "craving_trim");
  return { key, festival, days: own.filter((a) => a.reason === "festival_day").map((a) => a.day), adjustments: own };
}
