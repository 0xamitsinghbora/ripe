import { isProtected } from "@/lib/body/safety";
import { plannedWorkouts } from "@/lib/nutrition/buildNutritionInputs";
import type { Profile, ProfileData } from "@/shared/domain";

/** How often the question comes back. Missed periods are counted in months. */
export const PERIOD_CHECK_DAYS = 28;
/** From here missed periods are usually the menopause coming, not RED-S. */
export const PERIOD_CHECK_MAX_AGE = 50;

const DAY_MS = 86_400_000;
const YEAR_MS = 365.25 * DAY_MS;

type Fields = Pick<ProfileData, "sex" | "birthDate" | "goal" | "activityLevel" | "pace" | "safety" | "menopauseStage">;

/**
 * Whether to ask a woman if her periods have stopped (ISS-031). Eating too
 * little for the training (RED-S) shows as lost periods first, and a calorie
 * cut or six training days a week is where it starts. Asked every four weeks
 * of such a plan, counted from the plan's start or the last answer; the Safety
 * screen asks on the first day. Stopped when perimenopause or menopause is set.
 */
export function asksAboutPeriods(
  data: Fields | undefined,
  profile: Pick<Profile, "periodsAskedAt" | "targetHistory">,
  now = Date.now(),
): boolean {
  if (data?.sex !== "female" || isProtected(data) || data.menopauseStage !== undefined) return false;
  if ((now - data.birthDate) / YEAR_MS >= PERIOD_CHECK_MAX_AGE) return false;
  const atRisk = data.goal === "lose" || plannedWorkouts(data) === "6+";
  if (!atRisk) return false;
  const since = profile.periodsAskedAt ?? profile.targetHistory?.[0]?.at;
  return since !== undefined && now - since >= PERIOD_CHECK_DAYS * DAY_MS;
}

/** The answers with stopped periods added: calories hold steady and a doctor decides. */
export function withMissedPeriods(data: ProfileData): ProfileData {
  const safety = (data.safety ?? []).filter((c) => c !== "missed_periods");
  return { ...data, safety: [...safety, "missed_periods"] };
}
