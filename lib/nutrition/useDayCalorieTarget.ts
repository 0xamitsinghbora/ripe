import { useMemo } from "react";
import { cycleTargetAdjustmentForDay } from "@/lib/body/cycle";
import { useCycleLog } from "@/lib/body/cycleStore";
import { useProfile } from "@/lib/db/hooks";
import {
  DAY_TARGETS_KEY,
  EMPTY_DAY_TARGETS,
  type DayTargetsState,
} from "@/lib/db/repositories/dayTargetRepository";
import { dayTargetOf } from "@/lib/nutrition/dayTarget";
import { useStoredJson } from "@/lib/storage/mmkv";
import { maternityOf } from "@/shared/domain";
import { dayFloor } from "@/shared/nutrition/computeCalorieTarget";
import { isPaused, weekendBankKcal } from "@/shared/nutrition/dayTargets";

/**
 * The calorie target for one day (local midnight), with trims, festival and
 * weekend banking, a paused plan, and active cycle-phase adjustments applied.
 * Use this instead of `profile.targets.calories` wherever a specific day is shown.
 */
export function useDayCalorieTarget(day: number) {
  const profile = useProfile();
  const cycle = useCycleLog();
  const [state] = useStoredJson<DayTargetsState>(DAY_TARGETS_KEY, EMPTY_DAY_TARGETS);
  return useMemo(() => {
    const base = profile.targets.calories;
    const floor = dayFloor(profile.data, base);
    const weekendBanking = profile.data?.weekendBanking === true;
    const paused = isPaused(state.pause, day);
    const cycleAdj = paused
      ? undefined
      : cycleTargetAdjustmentForDay(cycle, day, {
          sex: profile.data?.sex,
          menopauseStage: profile.data?.menopauseStage,
          maternity: maternityOf(profile.data),
        });
    const baseCalories = dayTargetOf(profile, state, day);
    const calories = baseCalories + (cycleAdj?.kcalDelta ?? 0);
    const reasons = [...new Set(state.adjustments.filter((a) => a.day === day).map((a) => a.reason))];
    const banked = weekendBanking ? weekendBankKcal(day, base, floor) : 0;
    return {
      calories,
      base,
      change: calories - base,
      reasons,
      banked,
      paused,
      cycleAdjustment: cycleAdj,
    };
  }, [profile, cycle, state, day]);
}
