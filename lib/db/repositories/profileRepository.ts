import { storage } from "../../storage/mmkv";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import { applyMacroSplit, type MacroSplit } from "@/lib/nutrition/macroSplit";
import buildNutritionInputs from "@/lib/nutrition/buildNutritionInputs";
import computeNutritionTargets from "@/lib/nutrition/computeNutritionTargets";
import { startJourney } from "@/lib/nutrition/checkpoints";
import { withMissedPeriods } from "@/lib/body/periodCheck";
import { adaptationState } from "@/shared/plans/adaptation";
import type { MenopauseStage } from "@/shared/domain";
import type { Profile, ProfileData, Targets } from "../types";

/** MMKV-backed persistence for the single local user profile. */

const PROFILE_KEY = "profile";
/** Plenty for the weeks the burn is measured over. */
const MAX_TARGET_HISTORY = 60;

export const defaultTargets: Targets = {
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
  const raw = storage.getString(PROFILE_KEY);
  if (!raw) return defaultProfile;
  try {
    return JSON.parse(raw) as Profile;
  } catch {
    return defaultProfile;
  }
}

export function saveProfile(profile: Profile): void {
  storage.set(PROFILE_KEY, JSON.stringify(profile));
}

export function updateProfileData(data: ProfileData): void {
  const profile = getProfile();
  saveProfile({ ...profile, data });
}

export function completeOnboarding(params: {
  data: ProfileData;
  targets?: Targets;
}): void {
  const profile = getProfile();
  const now = Date.now();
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
  const targets = applyMacroSplit(computed, profile.macroSplit);
  const isSameGoal =
    before !== undefined &&
    before.goalReachedAt === undefined &&
    before.goalBodyFat === data.goalBodyFat &&
    before.goalExtraMuscle === data.goalExtraMuscle;
  const reached = isSameGoal ? (before.journey?.reached ?? 0) : 0;
  saveProfile({
    ...profile,
    data: { ...data, journey: startJourney(data, reached) },
    targets,
    targetHistory: [{ at: now, kcal: targets.calories }],
    planUpdatedAt: now,
    planNotice: undefined,
    hasCompletedOnboarding: true,
  });
}

/**
 * Updates daily targets when a new adaptation week begins without touching
 * `planUpdatedAt` or `targetHistory` (which govern adaptive TDEE pacing).
 */
export function applyAdaptationTargets(targets: Targets): void {
  const profile = getProfile();
  const nextTargets = applyMacroSplit(targets, profile.macroSplit);
  saveProfile({ ...profile, targets: nextTargets });
}

/** Saves a change the plan made by itself. */
export function applyPlanUpdate(params: {
  data: ProfileData;
  targets: Targets;
  notice?: Profile["planNotice"];
}): void {
  const profile = getProfile();
  const now = Date.now();
  const targets = applyMacroSplit(params.targets, profile.macroSplit);
  saveProfile({
    ...profile,
    data: params.data,
    targets,
    targetHistory: [
      ...(profile.targetHistory ?? []),
      { at: now, kcal: targets.calories },
    ].slice(-MAX_TARGET_HISTORY),
    planUpdatedAt: now,
    planNotice: params.notice ?? profile.planNotice,
  });
}

/**
 * Sets how calories divide between protein, fat and carbs, or with
 * `undefined` hands the split back to the plan. Calories don't change.
 */
export function setMacroSplit(split: MacroSplit | undefined): void {
  const profile = getProfile();
  const planned = profile.data
    ? computeNutritionTargets(buildNutritionInputs(profile.data, Date.now()))
    : profile.targets;
  // Recomputed calories could differ from the plan's adjusted ones; keep those.
  const base = { ...planned, calories: profile.targets.calories };
  const targets = split
    ? applyMacroSplit(base, split)
    : scaleToCalories(planned, profile.targets.calories);
  saveProfile({ ...profile, macroSplit: split, targets });
}

/** The plan's own split at the current calories. */
function scaleToCalories(planned: Targets, calories: number): Targets {
  const factor = planned.calories > 0 ? calories / planned.calories : 1;
  return {
    calories,
    protein: Math.round(planned.protein * factor),
    fat: Math.round(planned.fat * factor),
    carbs: Math.round(planned.carbs * factor),
  };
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

/**
 * The answer to "have your periods stopped?" (ISS-031). Stopped: the cut
 * ends at once, as the Safety screen's answer would end it, and a doctor
 * decides from here. Either way the question waits another four weeks.
 */
export function setMenopauseStage(stage: MenopauseStage | undefined): void {
  const profile = getProfile();
  if (!profile.data) return;
  const data: ProfileData = { ...profile.data, menopauseStage: stage };
  const targets = applyMacroSplit(computeNutritionTargets(buildNutritionInputs(data, Date.now())), profile.macroSplit);
  saveProfile({ ...profile, data, targets });
}

export function answerPeriods(stopped: boolean): void {
  const profile = getProfile();
  const now = Date.now();
  if (!stopped || !profile.data) {
    saveProfile({ ...profile, periodsAskedAt: now });
    return;
  }
  const data = withMissedPeriods(profile.data);
  const targets = applyMacroSplit(computeNutritionTargets(buildNutritionInputs(data)), profile.macroSplit);
  saveProfile({
    ...profile,
    data,
    targets,
    periodsAskedAt: now,
    planUpdatedAt: now,
    targetHistory: [...(profile.targetHistory ?? []), { at: now, kcal: targets.calories }].slice(-MAX_TARGET_HISTORY),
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

export function hasCompletedOnboarding(): boolean {
  return getProfile().hasCompletedOnboarding;
}

export function resetProfile(): void {
  storage.delete(PROFILE_KEY);
}
