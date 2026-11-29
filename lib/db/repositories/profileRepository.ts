import { storage } from "../../storage/mmkv";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import { applyMacroSplit, type MacroSplit } from "@/lib/nutrition/macroSplit";
import buildNutritionInputs from "@/lib/nutrition/buildNutritionInputs";
import computeNutritionTargets from "@/lib/nutrition/computeNutritionTargets";
import type { Profile, ProfileData, Targets } from "../types";

/** MMKV-backed persistence for the single local user profile. */

const PROFILE_KEY = "profile";
/** Plenty for the weeks the burn is measured over. */
const MAX_TARGET_HISTORY = 30;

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
  targets: Targets;
}): void {
  const profile = getProfile();
  const now = Date.now();
  const targets = applyMacroSplit(params.targets, profile.macroSplit);
  saveProfile({
    ...profile,
    data: {
      ...params.data,
      phaseStartedAt: now,
      goalReachedAt: undefined,
      stepsDone: undefined,
      extensions: undefined,
      asksLook: undefined,
    },
    targets,
    targetHistory: [{ at: now, kcal: targets.calories }],
    planUpdatedAt: now,
    planNotice: undefined,
    hasCompletedOnboarding: true,
  });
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
    ? computeNutritionTargets(buildNutritionInputs(profile.data))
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

export function declineTape(): void {
  saveProfile({ ...getProfile(), hasDeclinedTape: true });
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
