import type { LifestyleCondition, ProfileData, SafetyCondition } from "./domain";

type SafetyFields = Pick<ProfileData, "safety"> & Partial<Pick<ProfileData, "sex">>;
type LifestyleFields = Pick<ProfileData, "lifestyleConditions"> & Partial<Pick<ProfileData, "sex">>;

/**
 * Which safety gate the answers on the Safety screen put someone behind. With
 * several answers the strictest gate wins (ISS-010):
 * - `eating_disorder`: no numbers at all (calories, macros, weight, BMI,
 *   body fat, charts, body pictures), no plans, no upsells.
 * - `maternal` (pregnant, breastfeeding): no calorie or macro prescriptions,
 *   no plans, no upsells; an OB-GYN decides.
 * - `medical` (diabetes medicines, kidney disease, other doctor-treated
 *   conditions, periods stopped while dieting or training hard): no calorie
 *   or macro prescriptions, no plans; their doctor decides.
 * Each condition's own nutrition rule still applies under any gate (kidney
 * disease caps protein, pregnancy adds calories).
 */
export type SafetyGate = "eating_disorder" | "maternal" | "medical";

const WOMEN_ONLY: readonly SafetyCondition[] = ["pregnant", "breastfeeding", "missed_periods"];

/** Answers only a woman can give. */
export function isWomenOnly(condition: SafetyCondition): boolean {
  return WOMEN_ONLY.includes(condition);
}

/** The answers that count: the women-only ones only for women (picked before switching to male). */
export function activeConditions(data: SafetyFields | undefined): SafetyCondition[] {
  const safety = data?.safety ?? [];
  return safety.filter((c) => !isWomenOnly(c) || data?.sex === "female");
}

export function safetyGate(data: SafetyFields | undefined): SafetyGate | undefined {
  const conditions = activeConditions(data);
  if (conditions.length === 0) return undefined;
  if (conditions.includes("eating_disorder")) return "eating_disorder";
  if (conditions.includes("pregnant") || conditions.includes("breastfeeding")) return "maternal";
  return "medical";
}

/** No calorie or macro targets, and no meal plans or AI workout plans. */
export function hidesTargets(data: SafetyFields | undefined): boolean {
  return safetyGate(data) !== undefined;
}

/** No weight, BMI, body fat, charts, body pictures or logged calories either. */
export function hidesBodyNumbers(data: SafetyFields | undefined): boolean {
  return safetyGate(data) === "eating_disorder";
}

/** No paywall or Ripe Pro upsells. */
export function hidesUpsells(data: SafetyFields | undefined): boolean {
  const gate = safetyGate(data);
  return gate === "eating_disorder" || gate === "maternal";
}

/** Active non-blocking lifestyle conditions (`pcos` applies to females only) (ISS-091). */
export function activeLifestyleConditions(data: LifestyleFields | undefined): LifestyleCondition[] {
  const list = data?.lifestyleConditions ?? [];
  return list.filter((c) => c !== "pcos" || data?.sex === "female");
}

export function hasLifestyleConditions(data: LifestyleFields | undefined): boolean {
  return activeLifestyleConditions(data).length > 0;
}
