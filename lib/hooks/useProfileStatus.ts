import { useProfile } from "@/lib/db/hooks";
import type { Profile } from "@/lib/db/types";

type UseProfileStatusResult = {
  profile: Profile;
  isProfileLoading: boolean;
  hasCompletedOnboarding: boolean;
};

/**
 * Local profile status. The profile is read synchronously from MMKV, so there
 * is no loading state and no auth dependency.
 */
export default function useProfileStatus(): UseProfileStatusResult {
  const profile = useProfile();

  return {
    profile,
    isProfileLoading: false,
    hasCompletedOnboarding: profile.hasCompletedOnboarding,
  };
}
