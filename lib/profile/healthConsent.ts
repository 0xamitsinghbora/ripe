import type { Profile } from "@/shared/domain";

/** The screens where someone who says no can still delete what Ripe has. */
const WAYS_OUT = ["/account", "/delete-account"];

/**
 * Onboarding asks before Ripe uses health details. Anyone set up before it
 * did is asked once in the app, on every screen but the ways out.
 */
export function needsHealthConsent(profile: Pick<Profile, "hasCompletedOnboarding" | "data">, pathname: string): boolean {
  if (!profile.hasCompletedOnboarding || !profile.data) return false;
  if (profile.data.healthConsentAt !== undefined) return false;
  return !WAYS_OUT.some((way) => pathname.endsWith(way));
}
