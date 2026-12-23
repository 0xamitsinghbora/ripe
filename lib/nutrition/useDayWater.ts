import { cycleTargetAdjustmentForDay } from "@/lib/body/cycle";
import { useCycleLog } from "@/lib/body/cycleStore";
import { useProfile } from "@/lib/db/hooks";
import { dayKey } from "@/lib/mealPlan/planDay";
import { type DailyHydrationLog, getHydrationTarget, hydrationLogKey } from "@/lib/nutrition/hydration";
import { dayOf } from "@/lib/progress/streaks";
import { useStoredJson } from "@/lib/storage/mmkv";
import useMeasurementSystem from "@/lib/units/useMeasurementSystem";
import { dayRollover, maternityOf } from "@/shared/domain";

/**
 * A day's water against the target, live: a glass logged on the + screen
 * shows wherever this is read.
 */
export default function useDayWater(date: Date) {
  const profile = useProfile();
  const cycle = useCycleLog();
  const data = profile.data;
  const system = useMeasurementSystem();
  const maternity = maternityOf(data);
  const cycleAdj = cycleTargetAdjustmentForDay(cycle, date.getTime(), {
    sex: data?.sex,
    menopauseStage: data?.menopauseStage,
    maternity,
  });
  // Always the profile's target. The log's own `targetMl` is saved without
  // the profile (2.5 L), so reading it made the target jump from 2.6 L to
  // 2.5 L on the first glass.
  const targetMl = getHydrationTarget(data?.weight, data?.sex, {
    country: data?.country,
    maternity,
    phaseWaterMl: cycleAdj?.waterMlDelta,
  });
  const wakingDay = dayKey(new Date(dayOf(date.getTime(), dayRollover(data))));
  const [bucket] = useStoredJson<Record<string, DailyHydrationLog | undefined>>(hydrationLogKey(wakingDay), {});
  const log = bucket[wakingDay];
  return { totalMl: log?.totalMl ?? 0, targetMl, system, cycleWaterDeltaMl: cycleAdj?.waterMlDelta ?? 0 };
}
