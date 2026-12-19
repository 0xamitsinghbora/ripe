import type { DayTargetsState } from "@/lib/db/repositories/dayTargetRepository";
import type { Profile } from "@/shared/domain";
import { dayFloor } from "@/shared/nutrition/computeCalorieTarget";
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
    floor: dayFloor(profile.data, profile.targets.calories),
    pause: state.pause,
    weekendBanking: profile.data?.weekendBanking === true,
  });
}
