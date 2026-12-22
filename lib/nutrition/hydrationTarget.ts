import type { MaternityStage } from "@/shared/domain";

const TROPICAL_COUNTRIES = new Set([
  "IN", "PK", "BD", "LK", "NP", "BT", "MV",
  "SG", "MY", "TH", "ID", "PH",
  "AE", "SA", "QA", "OM", "KW", "BH",
]);

export type HydrationTargetOptions = {
  country?: string;
  maternity?: MaternityStage;
  /** Device-local cycle-phase fluid boost (e.g. +200 ml menstrual, +250 ml luteal). */
  phaseWaterMl?: number;
};

/**
 * Recommended daily water intake (ml):
 * - 35 ml/kg (or 2,000 ml female / 2,500 ml male when weight is unknown)
 * - +15% climate uplift only in tropical/South Asian/Gulf regions (or when region is unset)
 * - +300 ml when pregnant, +700 ml when breastfeeding
 * - Optional cycle-phase water boost for cycling female profiles
 * - Clamped to safe bounds (min 1,800 F / 2,000 M; max 4,000 ml, or 4,500 ml breastfeeding)
 */
export function computeHydrationTarget(
  weightKg?: number,
  sex?: "male" | "female",
  options?: HydrationTargetOptions,
): number {
  const base = !weightKg || weightKg <= 0 ? (sex === "female" ? 2000 : 2500) : weightKg * 35;
  const code = options?.country?.trim().toUpperCase();
  const isWarm = !code || TROPICAL_COUNTRIES.has(code);
  const maternityExtra =
    options?.maternity === "breastfeeding" ? 700 : options?.maternity === "pregnant" ? 300 : 0;
  const phaseExtra = options?.phaseWaterMl && options.phaseWaterMl > 0 ? options.phaseWaterMl : 0;
  const raw = base * (isWarm ? 1.15 : 1) + maternityExtra + phaseExtra;
  const floor = (sex === "female" ? 1800 : 2000) + maternityExtra;
  const cap = options?.maternity === "breastfeeding" ? 4500 : 4000;
  const clamped = Math.max(floor, Math.min(cap, raw));
  return Math.round(clamped / 50) * 50;
}
