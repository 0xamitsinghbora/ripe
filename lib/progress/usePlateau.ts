import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { isWaterDay } from "@/lib/body/cycle";
import { useCycleLog } from "@/lib/body/cycleStore";
import { useProfile, useRecentDaysMeals, useWeighIns } from "@/lib/db/hooks";
import { MOMENTS_KEY, NO_MOMENTS, type MomentsSeen } from "@/lib/db/repositories/momentsRepository";
import { useStoredJson } from "@/lib/storage/mmkv";
import { detectPlateau, type Plateau } from "./plateau";
import { useVisitTime } from "./useProgress";

/** The longest window a plateau is measured over. */
const WINDOW_DAYS = 14;

/** A plateau to explain now, or null; with whether water before a period may be part of it. */
export default function usePlateau(): { plateau: Plateau | null; periodNear: boolean; now: number } {
  const now = useVisitTime();
  const { data } = useProfile();
  const weighIns = useWeighIns();
  const meals = useRecentDaysMeals(WINDOW_DAYS);
  const cycle = useCycleLog();
  const until = Math.max(now, weighIns.at(-1)?.at ?? 0);
  const loggedDays = meals.filter((day) => calculateDayTotals(day).macros.calories > 0).length;
  return {
    plateau: detectPlateau({ weighIns, now: until, goal: data?.goal, loggedDays }),
    periodNear: isWaterDay(until, cycle.periods, data?.menopauseStage),
    now: until,
  };
}

/** "Eat 100 kcal less" picked during this plateau, or undefined. */
export function usePlateauTrim(now: number) {
  const [seen] = useStoredJson<MomentsSeen>(MOMENTS_KEY, NO_MOMENTS);
  const trim = seen.plateauTrim;
  return trim && now - trim.at < WINDOW_DAYS * 86_400_000 ? trim : undefined;
}
