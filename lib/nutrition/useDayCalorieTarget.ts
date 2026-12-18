import { useMemo } from "react";
import { useProfile } from "@/lib/db/hooks";
import {
  DAY_TARGETS_KEY,
  EMPTY_DAY_TARGETS,
  type DayTargetsState,
} from "@/lib/db/repositories/dayTargetRepository";
import { useStoredJson } from "@/lib/storage/mmkv";
import { dayCalorieTarget, isPaused } from "@/shared/nutrition/dayTargets";
import { calorieFloor } from "@/shared/nutrition/computeCalorieTarget";

/**
 * The calorie target for one day (local midnight), with trims, festival
 * banking and a paused plan applied. Use this instead of
 * `profile.targets.calories` wherever a specific day is shown.
 */
export function useDayCalorieTarget(day: number) {
  const profile = useProfile();
  const [state] = useStoredJson<DayTargetsState>(DAY_TARGETS_KEY, EMPTY_DAY_TARGETS);
  // Sex unknown (onboarding not finished): use the lower floor, so a trim never lifts a target set below 1,600.
  return useMemo(() => {
    const base = profile.targets.calories;
    const calories = dayCalorieTarget({
      base,
      day,
      adjustments: state.adjustments,
      floor: calorieFloor(profile.data?.sex ?? "female"),
      pause: state.pause,
    });
    const reasons = [...new Set(state.adjustments.filter((a) => a.day === day).map((a) => a.reason))];
    return { calories, base, change: calories - base, reasons, paused: isPaused(state.pause, day) };
  }, [profile, state, day]);
}
