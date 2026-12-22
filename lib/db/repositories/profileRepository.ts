import { readJson, storage, writeJson } from "../../storage/mmkv";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import { applyMacroSplit } from "@/lib/nutrition/macroSplit";
import { calorieRange } from "@/lib/nutrition/calorieRange";
import { applyCustomTargets, customFor, isCustom, planTargets } from "@/lib/nutrition/customTargets";
import buildNutritionInputs from "@/shared/nutrition/buildNutritionInputs";
import computeNutritionTargets from "@/shared/nutrition/computeNutritionTargets";
import { startJourney } from "@/shared/nutrition/checkpoints";
import { adaptationState } from "@/shared/plans/adaptation";
import { normalizeSkinConcerns, type MenopauseStage, type Profile, type ProfileData, type SkinConcern, type TapeEntry, type Targets } from "@/shared/domain";

/** MMKV-backed persistence for the single local user profile. */

export const PROFILE_KEY = "profile";
/** Plenty for the weeks the burn is measured over. */
const MAX_TARGET_HISTORY = 60;

const defaultTargets: Targets = {
  calories: macrosToKcal({ carbs: 200, protein: 150, fat: 80 }),
  carbs: 200,
  protein: 150,
  fat: 80,
};

export const defaultProfile: Profile = {
  targets: defaultTargets,
  hasCompletedOnboarding: false,
};

export function getProfile(): Profile {
  return readJson<Profile>(PROFILE_KEY, defaultProfile);
}

function saveProfile(profile: Profile): void {
  writeJson(PROFILE_KEY, profile);
}

/**
 * `targets` and `suggestedTargets` for new numbers from the plan: the user's
 * own changes stay on top, and targets they asked to hold don't move.
 */
function withPlanTargets(profile: Profile, data: ProfileData, plan: Targets): Pick<Profile, "targets" | "suggestedTargets"> {
  if (profile.holdsTargets) return { targets: profile.targets, suggestedTargets: plan };
  if (!profile.kcalShift && !profile.macroSplit) return { targets: plan, suggestedTargets: undefined };
  return { targets: applyCustomTargets(plan, profile, calorieRange(data).min), suggestedTargets: plan };
}

export function updateProfileData(data: ProfileData): void {
  const profile = getProfile();
  saveProfile({ ...profile, data });
}

/** They agreed to Ripe using their health details. */
export function saveHealthConsent(now = Date.now()): void {
  const { data } = getProfile();
  if (data) updateProfileData({ ...data, healthConsentAt: now });
}

/** The profile a new plan would give, without saving it: what `completeOnboarding` saves. */
export function planProfileFor(
  profile: Profile,
  params: { data: ProfileData; targets?: Targets },
  now = Date.now(),
): Profile {
  // A new goal is a new journey: checkpoints start again from 1. The same goal
  // at a new effort or activity keeps the checkpoints already won.
  const before = profile.hasCompletedOnboarding ? profile.data : undefined;
  const fullTargetProtein = computeNutritionTargets(buildNutritionInputs(params.data)).protein;
  const existingStart = before?.adaptationStartedAt ?? before?.phaseStartedAt;
  const isBigJump =
    before !== undefined &&
    !adaptationState(existingStart, now).isRamping &&
    fullTargetProtein >= profile.targets.protein + 20;
  const adaptationStartedAt =
    params.data.adaptationStartedAt ?? (isBigJump ? now : (existingStart ?? now));
  const adaptationBaselineProteinG = isBigJump
    ? profile.targets.protein
    : before?.adaptationBaselineProteinG;
  const data: ProfileData = {
    ...params.data,
    phaseStartedAt: now,
    adaptationStartedAt,
    ...(adaptationBaselineProteinG !== undefined ? { adaptationBaselineProteinG } : {}),
    goalReachedAt: undefined,
    stepsDone: undefined,
    extensions: undefined,
    asksLook: undefined,
  };
  const computed = params.targets && !isBigJump
    ? params.targets
    : computeNutritionTargets(buildNutritionInputs(data, now));
  // A new plan sets new calories; only the chosen split carries over.
  const targets = applyMacroSplit(computed, profile.macroSplit);
  const isSameGoal =
    before !== undefined &&
    before.goalReachedAt === undefined &&
    before.goalBodyFat === data.goalBodyFat &&
    before.goalExtraMuscle === data.goalExtraMuscle;
  const reached = isSameGoal ? (before.journey?.reached ?? 0) : 0;
  return {
    ...profile,
    data: { ...data, journey: startJourney(data, reached) },
    targets,
    suggestedTargets: profile.macroSplit ? computed : undefined,
    kcalShift: undefined,
    targetHistory: [{ at: now, kcal: targets.calories }],
    planUpdatedAt: now,
    planNotice: undefined,
    hasCompletedOnboarding: true,
  };
}

export function completeOnboarding(params: { data: ProfileData; targets?: Targets }): void {
  saveProfile(planProfileFor(getProfile(), params));
}

/**
 * Updates daily targets when a new adaptation week begins without touching
 * `planUpdatedAt` or `targetHistory` (which govern adaptive TDEE pacing).
 */
export function applyAdaptationTargets(targets: Targets): void {
  const profile = getProfile();
  if (!profile.data) return;
  saveProfile({ ...profile, ...withPlanTargets(profile, profile.data, targets) });
}

/** Saves a change the plan made by itself. */
export function applyPlanUpdate(params: {
  data: ProfileData;
  targets: Targets;
  notice?: Profile["planNotice"];
}): void {
  const profile = getProfile();
  const now = Date.now();
  const next = withPlanTargets(profile, params.data, params.targets);
  const { targets } = next;
  // The notice talks about the numbers the user eats by, not the plan's own.
  const notice = params.notice && {
    ...params.notice,
    ...(next.suggestedTargets ? { fromKcal: profile.targets.calories, toKcal: targets.calories } : {}),
  };
  // Held targets and nothing else to tell: the plan learned quietly.
  const isSilent =
    profile.holdsTargets === true && notice?.kind === "update" && !notice.checkpoint && notice.toArrival === undefined;
  saveProfile({
    ...profile,
    data: params.data,
    ...next,
    targetHistory: [
      ...(profile.targetHistory ?? []),
      { at: now, kcal: targets.calories },
    ].slice(-MAX_TARGET_HISTORY),
    planUpdatedAt: now,
    planNotice: isSilent ? profile.planNotice : (notice ?? profile.planNotice),
  });
}

export function dismissPlanNotice(): void {
  saveProfile({ ...getProfile(), planNotice: undefined });
}

/** Keeps the picture question away until the next step ends. */
export function skipLook(): void {
  const profile = getProfile();
  if (!profile.data) return;
  saveProfile({ ...profile, data: { ...profile.data, asksLook: undefined } });
}

export function setMenopauseStage(stage: MenopauseStage | undefined): void {
  const profile = getProfile();
  if (!profile.data) return;
  const data: ProfileData = { ...profile.data, menopauseStage: stage };
  const plan = computeNutritionTargets(buildNutritionInputs(data, Date.now()));
  saveProfile({ ...profile, data, ...withPlanTargets(profile, data, plan) });
}

/** Updates skin concerns without altering calorie, macro or water targets. */
export function setSkinConcerns(concerns: readonly SkinConcern[] | undefined): void {
  const profile = getProfile();
  if (!profile.data) return;
  const next = concerns === undefined ? undefined : normalizeSkinConcerns(concerns);
  saveProfile({ ...profile, data: { ...profile.data, skinConcerns: next } });
}

/** What `setTargets`, `resetTargets` and `setHoldsTargets` change, for Undo. */
export type TargetChoices = Pick<
  Profile,
  "targets" | "suggestedTargets" | "kcalShift" | "macroSplit" | "holdsTargets" | "targetHistory"
>;

/** A target the user set is in force from today; several taps in a day are one change. */
function historyWith(profile: Profile, kcal: number): Profile["targetHistory"] {
  const history = profile.targetHistory ?? [];
  const now = Date.now();
  const last = history.at(-1);
  if (last?.kcal === kcal) return history;
  const isToday = last !== undefined && new Date(last.at).toDateString() === new Date(now).toDateString();
  const kept = isToday && history.length > 1 ? history.slice(0, -1) : history;
  return [...kept, { at: now, kcal }].slice(-MAX_TARGET_HISTORY);
}

/** Saves targets the user set by hand. Later plan updates keep the change. */
export function setTargets(targets: Targets): void {
  const profile = getProfile();
  const plan = planTargets(profile);
  saveProfile({
    ...profile,
    targets,
    suggestedTargets: plan,
    ...customFor(plan, targets),
    targetHistory: historyWith(profile, targets.calories),
  });
}

/** Back to what the plan suggests. Returns what was there, for `restoreTargets`. */
export function resetTargets(): TargetChoices | undefined {
  const profile = getProfile();
  if (!isCustom(profile)) return undefined;
  const { targets, suggestedTargets, kcalShift, macroSplit, holdsTargets, targetHistory } = profile;
  const plan = planTargets(profile);
  saveProfile({
    ...profile,
    targets: plan,
    suggestedTargets: undefined,
    kcalShift: undefined,
    macroSplit: undefined,
    targetHistory: historyWith(profile, plan.calories),
  });
  return { targets, suggestedTargets, kcalShift, macroSplit, holdsTargets, targetHistory };
}

export function restoreTargets(before: TargetChoices): void {
  saveProfile({ ...getProfile(), ...before });
}

/** Whether the plan may change the targets by itself. Turned back on, they catch up at once. */
export function setHoldsTargets(holdsTargets: boolean): void {
  const profile = getProfile();
  if (holdsTargets || !profile.data) {
    saveProfile({ ...profile, holdsTargets });
    return;
  }
  const next = withPlanTargets({ ...profile, holdsTargets }, profile.data, planTargets(profile));
  saveProfile({
    ...profile,
    holdsTargets,
    ...next,
    targetHistory: historyWith(profile, next.targets.calories),
  });
}

/** About ten years of measuring every two weeks. */
const MAX_MEASUREMENTS = 260;

/** Adds a time with the tape; a second one on the same day replaces the first. */
export function addMeasurement(entry: TapeEntry): void {
  const profile = getProfile();
  const day = new Date(entry.at).toDateString();
  const others = (profile.measurements ?? []).filter((m) => new Date(m.at).toDateString() !== day);
  saveProfile({
    ...profile,
    measurements: [...others, entry].sort((a, b) => a.at - b.at).slice(-MAX_MEASUREMENTS),
  });
}

export function declineTape(): void {
  saveProfile({ ...getProfile(), hasDeclinedTape: true });
}

/** Days kept: the burn looks back four weeks. */
const MAX_INCOMPLETE_DAYS = 60;

/** Marks a day (its local midnight) as not fully logged, or clears the mark. */
export function setDayIncomplete(day: number, incomplete: boolean): void {
  const profile = getProfile();
  const others = (profile.incompleteDays ?? []).filter((d) => d !== day);
  const incompleteDays = (incomplete ? [...others, day] : others).sort((a, b) => a - b).slice(-MAX_INCOMPLETE_DAYS);
  saveProfile({ ...profile, incompleteDays });
}

export function snoozeWeighIn(): void {
  saveProfile({ ...getProfile(), weighInAskedAt: Date.now() });
}

export function resetProfile(): void {
  storage.delete(PROFILE_KEY);
}
