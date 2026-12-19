import {
  addDayAdjustments,
  getDayTargets,
  type DayTargetsState,
} from "@/lib/db/repositories/dayTargetRepository";
import {
  getAnsweredFestivals,
  getKeptFestivals,
  markFestivalAnswered,
} from "@/lib/db/repositories/festivalRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { dayOf } from "@/lib/progress/streaks";
import { dayRollover, type Profile } from "@/shared/domain";
import { calorieFloor } from "@/shared/nutrition/computeCalorieTarget";
import type { DayAdjustment } from "@/shared/nutrition/dayTargets";
import { FESTIVALS, festivalBanking, upcomingFestival, type Festival } from "@/shared/nutrition/festivals";

export type FestivalOffer = { key: string; festival: Festival; days: number[] };

/** What the festival card depends on. Screens pass what they subscribe to, so an answer redraws them. */
export type FestivalState = {
  profile: Pick<Profile, "targets" | "data">;
  dayTargets: DayTargetsState;
  kept: readonly Festival[];
  answered: readonly string[];
};

const savedState = (): FestivalState => ({
  profile: getProfile(),
  dayTargets: getDayTargets(),
  kept: getKeptFestivals(),
  answered: getAnsweredFestivals(),
});

const todayIn = (state: FestivalState, now: number) => dayOf(now, dayRollover(state.profile.data));

/** The festival card to show today, if one is 1 to 5 days away and not yet answered. */
export function festivalOffer(now = Date.now(), state = savedState()): FestivalOffer | null {
  const next = upcomingFestival(todayIn(state, now), state.kept);
  if (!next) return null;
  const key = `${next.festival}:${next.days[0]}`;
  return state.answered.includes(key) ? null : { key, ...next };
}

/** The calories accepting the offer would move. */
function bankingFor(offer: FestivalOffer, today: number, { profile, dayTargets }: FestivalState): DayAdjustment[] {
  return festivalBanking({
    id: offer.key,
    base: profile.targets.calories,
    // Unknown sex: the lower floor, as elsewhere in the app.
    floor: calorieFloor(profile.data?.sex ?? "female"),
    today,
    festivalDays: offer.days,
    pause: dayTargets.pause,
  });
}

/** "Sounds good": banks calories for the festival. Returns the adjustments' id, for Undo. */
export function acceptFestivalOffer(offer: FestivalOffer, now = Date.now()): string {
  const state = savedState();
  const today = todayIn(state, now);
  addDayAdjustments(bankingFor(offer, today, state), today);
  markFestivalAnswered(offer.key);
  return offer.key;
}

/** "No thanks": the card doesn't come back for this festival. */
export function declineFestivalOffer(offer: FestivalOffer): void {
  markFestivalAnswered(offer.key);
}

export type FestivalWeek = FestivalOffer & {
  adjustments: DayAdjustment[];
  /** Not answered yet: ask. Otherwise it's already in the plan. */
  isOffer: boolean;
  today: number;
};

/** The festival to show on Food: one to ask about, or one the plan is making room for. */
export function festivalWeek(now: number, state: FestivalState): FestivalWeek | null {
  const today = todayIn(state, now);
  const offer = festivalOffer(now, state);
  if (offer) return { ...offer, adjustments: bankingFor(offer, today, state), isOffer: true, today };
  const saved = state.dayTargets.adjustments.filter((a) => a.reason !== "craving_trim");
  const key = saved.find((a) => a.reason === "festival_day" && a.day >= today)?.id;
  const festival = FESTIVALS.find((f) => key?.startsWith(`${f}:`));
  if (!key || !festival) return null;
  const adjustments = saved.filter((a) => a.id === key);
  const days = adjustments.filter((a) => a.reason === "festival_day").map((a) => a.day);
  return { key, festival, days, adjustments, isOffer: false, today };
}
