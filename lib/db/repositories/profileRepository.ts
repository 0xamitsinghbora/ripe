import { storage } from "../../storage/mmkv";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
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
    targets: params.targets,
    targetHistory: [{ at: now, kcal: params.targets.calories }],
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
  saveProfile({
    ...profile,
    data: params.data,
    targets: params.targets,
    targetHistory: [
      ...(profile.targetHistory ?? []),
      { at: now, kcal: params.targets.calories },
    ].slice(-MAX_TARGET_HISTORY),
    planUpdatedAt: now,
    planNotice: params.notice ?? profile.planNotice,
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
