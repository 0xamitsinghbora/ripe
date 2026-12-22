import { recalibrateBody } from "@/lib/api/client";
import { applyPlanUpdate } from "@/lib/db/repositories/profileRepository";
import { planProfile } from "@/lib/nutrition/customTargets";
import type { LookKey } from "@/shared/body/assessBody";
import type { Profile, ProfileData } from "@/shared/domain";

/** Recalibrates the user's plan on the server after picking their current look and saves the result. */
export async function recalibrateFromLook(profile: Profile, data: ProfileData, key: LookKey): Promise<void> {
  const answered = { ...data, look: { key, weight: data.weight } };
  const res = await recalibrateBody({ mode: "look", profile: planProfile(profile), data: answered, now: Date.now() });
  applyPlanUpdate(res);
}
