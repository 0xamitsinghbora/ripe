import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { isWaterDay } from "@/lib/body/cycle";
import { useCycleLog } from "@/lib/body/cycleStore";
import { useProfile, useRecentDaysMeals, useWeighIns } from "@/lib/db/hooks";
import { MOMENTS_KEY, NO_MOMENTS, type MomentsSeen } from "@/lib/db/repositories/momentsRepository";
import { useStoredJson } from "@/lib/storage/mmkv";
import { hasLifestyleConditions, maternityOf } from "@/shared/domain";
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
  const waterDay =
    data?.sex === "female" && cycle.enabled && cycle.hidesWaterDays !== false && data.menopauseStage !== "menopause"
      ? (at: number) => isWaterDay(at, cycle.periods, data.menopauseStage, cycle.usualCycleDays)
      : undefined;
  return {
    plateau: detectPlateau({
      weighIns,
      now: until,
      goal: data?.goal,
      loggedDays,
      phaseStartedAt: data?.phaseStartedAt,
      goalReachedAt: data?.goalReachedAt,
      isMaternity: Boolean(maternityOf(data)),
      hasLifestyleCondition: Boolean(data && hasLifestyleConditions(data)),
      isWaterDay: waterDay,
    }),
    periodNear: waterDay ? waterDay(until) : false,
    now: until,
  };
}

/** "Eat 100 kcal less" picked by the user, kept available to undo until they restore it. */
export function usePlateauTrim(_now?: number) {
  const [seen] = useStoredJson<MomentsSeen>(MOMENTS_KEY, NO_MOMENTS);
  return seen.plateauTrim;
}
