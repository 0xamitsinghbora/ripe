import type { DailyMovement, ProfileData } from "@/shared/domain";

type Params = {
  activityLevel: ProfileData["activityLevel"];
  dailyMovement?: DailyMovement;
};

const neatMap: Record<ProfileData["activityLevel"], number> = {
  sedentary: 1.25,
  lightly_active: 1.35,
  moderately_active: 1.45,
  very_active: 1.65,
};

/**
 * Added for a day spent moving. A desk day adds nothing. Kept modest:
 * measured weigh-ins correct the rest.
 */
const movementExtra: Record<DailyMovement, number> = {
  desk: 0,
  walking: 0.05,
  on_feet: 0.15,
  manual: 0.3,
};

export default function getNeatMultiplier({ activityLevel, dailyMovement }: Params) {
  return neatMap[activityLevel] + (dailyMovement ? movementExtra[dailyMovement] : 0);
}
