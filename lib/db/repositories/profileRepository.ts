import { storage } from "../../storage/mmkv";
import macrosToKcal from "../../utils/macrosToKcal";
import type { Profile, ProfileData, Targets } from "../types";

/** MMKV-backed persistence for the single local user profile. */

const PROFILE_KEY = "profile";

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

export function setTargets(targets: Targets): void {
  const profile = getProfile();
  saveProfile({ ...profile, targets });
}

export function completeOnboarding(params: {
  data: ProfileData;
  targets: Targets;
}): void {
  const profile = getProfile();
  saveProfile({
    ...profile,
    data: params.data,
    targets: params.targets,
    hasCompletedOnboarding: true,
  });
}

export function hasCompletedOnboarding(): boolean {
  return getProfile().hasCompletedOnboarding;
}

export function resetProfile(): void {
  storage.delete(PROFILE_KEY);
}
