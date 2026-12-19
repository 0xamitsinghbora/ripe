import { useMemo } from "react";
import { useProfile } from "@/lib/db/hooks";
import {
  DAY_TARGETS_KEY,
  EMPTY_DAY_TARGETS,
  type DayTargetsState,
} from "@/lib/db/repositories/dayTargetRepository";
import { useStoredJson } from "@/lib/storage/mmkv";
import { dayCalorieTarget, isPaused, weekendBankKcal } from "@/shared/nutrition/dayTargets";
import { calorieFloor } from "@/shared/nutrition/computeCalorieTarget";

/**
 * The calorie target for one day (local midnight), with trims, festival and
 * weekend banking and a paused plan applied. Use this instead of
 * `profile.targets.calories` wherever a specific day is shown.
 */
export function useDayCalorieTarget(day: number) {
  const profile = useProfile();
  const [state] = useStoredJson<DayTargetsState>(DAY_TARGETS_KEY, EMPTY_DAY_TARGETS);
  // Sex unknown (onboarding not finished): use the lower floor, so a trim never lifts a target set below 1,600.
  return useMemo(() => {
    const base = profile.targets.calories;
    const floor = calorieFloor(profile.data?.sex ?? "female");
    const weekendBanking = profile.data?.weekendBanking === true;
    const calories = dayCalorieTarget({
      base,
      day,
      adjustments: state.adjustments,
      floor,
      pause: state.pause,
      weekendBanking,
    });
    const reasons = [...new Set(state.adjustments.filter((a) => a.day === day).map((a) => a.reason))];
    const banked = weekendBanking ? weekendBankKcal(day, base, floor) : 0;
    return { calories, base, change: calories - base, reasons, banked, paused: isPaused(state.pause, day) };
  }, [profile, state, day]);
}
