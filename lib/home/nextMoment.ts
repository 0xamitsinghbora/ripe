import { isWaterDay } from "@/lib/body/cycle";
import { getCycleLog } from "@/lib/body/cycleStore";
import { getDayTargets } from "@/lib/db/repositories/dayTargetRepository";
import { getAllMeals } from "@/lib/db/repositories/mealRepository";
import { getShownMilestones, markMilestoneShown } from "@/lib/db/repositories/milestoneRepository";
import { getMomentsSeen, markMoment } from "@/lib/db/repositories/momentsRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { getWeighIns } from "@/lib/db/repositories/bodyweightRepository";
import { skippedDaySet } from "@/lib/plans/pauseActions";
import { newMilestone } from "@/lib/progress/milestones";
import { addLocalDays } from "@/lib/progress/streaks";
import { dayRollover } from "@/shared/domain";
import { COMING_BACK_AFTER_DAYS, daysSinceLastLog, missedDays } from "./comingBack";

export type Moment = {
  href: "/app/(home)/coming-back" | "/app/(home)/goal-reached" | `/app/(home)/milestone?pct=${number}`;
  /** Call when it's shown, so it comes once. */
  markShown: () => void;
};

/** The one full-screen moment due now, if any: back after a break, the goal, then a milestone. */
export function nextMoment(now = Date.now()): Moment | null {
  const profile = getProfile();
  const { data, planNotice } = profile;
  if (!profile.hasCompletedOnboarding || !data) return null;
  const seen = getMomentsSeen();

  const meals = getAllMeals();
  const rollover = dayRollover(data);
  const since = daysSinceLastLog(meals, now, rollover);
  if (since !== null && since >= COMING_BACK_AFTER_DAYS && !getDayTargets().pause) {
    const missed = missedDays(meals, now, rollover);
    const cameBackFrom = addLocalDays(missed[0], -1);
    const skipped = skippedDaySet(now);
    // Days of a pause were a choice, not an absence.
    if (seen.cameBackFrom !== cameBackFrom && missed.some((day) => !skipped.has(day))) {
      return {
        href: "/app/(home)/coming-back",
        markShown: () => {
          markMoment({ cameBackFrom });
        },
      };
    }
  }

  const { goalReachedAt } = data;
  if (planNotice?.kind === "goal" && goalReachedAt !== undefined && seen.goalReachedAt !== goalReachedAt) {
    return {
      href: "/app/(home)/goal-reached",
      markShown: () => {
        markMoment({ goalReachedAt });
      },
    };
  }

  const cycle = getCycleLog();
  const waterFn =
    data.sex === "female" && cycle.enabled && cycle.hidesWaterDays !== false && data.menopauseStage !== "menopause"
      ? (at: number) => isWaterDay(at, cycle.periods, data.menopauseStage, cycle.usualCycleDays)
      : undefined;
  const pct = newMilestone({
    goal: data.goal,
    weighIns: getWeighIns(),
    shown: getShownMilestones(),
    now,
    phaseStartedAt: data.phaseStartedAt,
    isWaterDay: waterFn,
  });
  return pct === null
    ? null
    : {
        href: `/app/(home)/milestone?pct=${pct}`,
        markShown: () => {
          markMilestoneShown(pct);
        },
      };
}
