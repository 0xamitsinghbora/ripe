import { addDayAdjustments, getDayTargets } from "@/lib/db/repositories/dayTargetRepository";
import { getKeptFestivals, isFestivalAnswered, markFestivalAnswered } from "@/lib/db/repositories/festivalRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { dayOf } from "@/lib/progress/streaks";
import { calorieFloor } from "@/shared/nutrition/computeCalorieTarget";
import { dayRollover } from "@/shared/domain";
import { festivalBanking, upcomingFestival, type Festival } from "@/shared/nutrition/festivals";

export type FestivalOffer = { key: string; festival: Festival; days: number[] };

/** The festival card to show today, if one is 1 to 5 days away and not yet answered. */
export function festivalOffer(now = Date.now()): FestivalOffer | null {
  const today = dayOf(now, dayRollover(getProfile().data));
  const next = upcomingFestival(today, getKeptFestivals());
  if (!next) return null;
  const key = `${next.festival}:${next.days[0]}`;
  return isFestivalAnswered(key) ? null : { key, ...next };
}

/** "Sounds good": banks calories for the festival. Returns the adjustments' id, for Undo. */
export function acceptFestivalOffer(offer: FestivalOffer, now = Date.now()): string {
  const profile = getProfile();
  const today = dayOf(now, dayRollover(profile.data));
  const adjustments = festivalBanking({
    id: offer.key,
    base: profile.targets.calories,
    // Unknown sex: the lower floor, as elsewhere in the app.
    floor: calorieFloor(profile.data?.sex ?? "female"),
    today,
    festivalDays: offer.days,
    pause: getDayTargets().pause,
  });
  addDayAdjustments(adjustments, today);
  markFestivalAnswered(offer.key);
  return offer.key;
}

/** "No thanks": the card doesn't come back for this festival. */
export function declineFestivalOffer(offer: FestivalOffer): void {
  markFestivalAnswered(offer.key);
}
