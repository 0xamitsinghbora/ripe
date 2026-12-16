import { activeLifestyleConditions, type ProfileData } from "@/shared/domain";
import type { VerdictProfile } from "@/shared/nutrition/productVerdict";

/** What the product verdict needs from the profile, and nothing more (it goes to the server for swaps). */
export function verdictProfileOf(data: ProfileData | undefined): VerdictProfile {
  if (!data) return {};
  const conditions = activeLifestyleConditions(data);
  const allergies = (data.allergies ?? []).filter((a) => a.trim() && a !== "none");
  return {
    goal: data.goal,
    ...(conditions.length > 0 ? { conditions } : {}),
    ...(data.dietaryPreference && data.dietaryPreference !== "none" ? { diet: data.dietaryPreference } : {}),
    ...(allergies.length > 0 ? { allergies } : {}),
  };
}
