import type { DayTargetsState } from "@/lib/db/repositories/dayTargetRepository";
import type { Profile } from "@/shared/domain";
import { calorieFloor } from "@/shared/nutrition/computeCalorieTarget";
import { dayCalorieTarget } from "@/shared/nutrition/dayTargets";

/** The calorie target for one day (local midnight): trims, banking and a paused plan applied. */
export function dayTargetOf(
  profile: Pick<Profile, "targets" | "data">,
  state: Pick<DayTargetsState, "adjustments" | "pause">,
  day: number,
): number {
  return dayCalorieTarget({
    base: profile.targets.calories,
    day,
    adjustments: state.adjustments,
    // Sex unknown (onboarding not finished): the lower floor, so a trim never lifts a target set below 1,600.
    floor: calorieFloor(profile.data?.sex ?? "female"),
    pause: state.pause,
    weekendBanking: profile.data?.weekendBanking === true,
  });
}
