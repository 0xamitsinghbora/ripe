import { addLocalDays } from "@/lib/progress/streaks";

/** Days saved up before a festival, as `festivalBanking` does it. */
const DAYS_BEFORE = 4;

/** The seven days to draw around a festival: the days that save for it, then the festival itself. */
export function festivalWeekDays(festivalDays: readonly number[]): number[] {
  const from = addLocalDays(Math.min(...festivalDays), -DAYS_BEFORE);
  return Array.from({ length: 7 }, (_, i) => addLocalDays(from, i));
}
