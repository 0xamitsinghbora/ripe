import type { ProfileData } from "@/lib/db/types";
import { activeConditions } from "@/shared/safety";

export {
  activeConditions,
  activeLifestyleConditions,
  hasLifestyleConditions,
  isWomenOnly,
  safetyGate,
  hidesTargets,
  hidesBodyNumbers,
  hidesUpsells,
  type SafetyGate,
} from "@/shared/safety";

/**
 * Pregnant or breastfeeding, for the calories a baby needs. Both at once
 * (feeding while pregnant again) gets breastfeeding's larger extra.
 */
export function motherhoodOf(data: Pick<ProfileData, "safety" | "sex">): "pregnant" | "breastfeeding" | undefined {
  const conditions = activeConditions(data);
  if (conditions.includes("breastfeeding")) return "breastfeeding";
  return conditions.includes("pregnant") ? "pregnant" : undefined;
}

/**
 * Pregnant, breastfeeding, with an eating disorder now or before, or with a
 * condition where losing weight needs a doctor (diabetes medicines that can
 * drop blood sugar, kidney disease, anything else a doctor is treating): the
 * app keeps calories steady and doesn't ask about weight or looks.
 */
export function isProtected(data: { safety?: ProfileData["safety"]; sex?: ProfileData["sex"] }): boolean {
  return activeConditions(data).length > 0;
}
