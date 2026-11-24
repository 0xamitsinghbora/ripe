import type { ProfileData } from "@/lib/db/types";

/**
 * Pregnant, breastfeeding, or with an eating disorder now or before: the app
 * keeps calories steady and doesn't ask about weight or looks.
 */
export function isProtected(data: {
  safety?: ProfileData["safety"];
  sex?: ProfileData["sex"];
}): boolean {
  if (data.safety === "eating_disorder") return true;
  return data.safety === "pregnant" && data.sex === "female";
}
