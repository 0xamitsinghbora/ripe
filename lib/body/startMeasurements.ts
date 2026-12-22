import assessBody, { getCurrentTrouser } from "@/shared/body/assessBody";
import estimateMeasurements from "@/lib/body/estimateMeasurements";
import type { TapeKey } from "@/lib/body/measurements";
import { computeFfmi } from "@/shared/nutrition/bodyProjection";
import { inToCm } from "@/lib/units/conversions";
import { formatMeasurement } from "@/lib/units/localization";
import type { MeasurementSystem, ProfileData } from "@/shared/domain";

export type WaistSource = "tape" | "jeans" | "estimate";

export type WaistReading = {
  /** Waist in cm. For jeans, the onboarding inch size rounded to cm. */
  cm: number;
  source: Exclude<WaistSource, "estimate">;
};

/** Saved waist from a tape measurement or a current onboarding jeans size. */
export function savedWaist(data: ProfileData): WaistReading | undefined {
  if (data.waist !== undefined) return { cm: data.waist, source: "tape" };
  const trouser = getCurrentTrouser(data);
  if (trouser !== undefined) return { cm: Math.round(inToCm(trouser)), source: "jeans" };
  return undefined;
}

/** Formatted saved waist, e.g. "86 cm" (tape) or "86 cm (jeans)" (onboarding size). */
export function formatSavedWaist(waist: WaistReading, system: MeasurementSystem | undefined): string {
  const formatted = formatMeasurement(waist.cm, system);
  return waist.source === "jeans" ? `${formatted} (jeans)` : formatted;
}

/** The last measurements, using the onboarding jeans waist before falling back to a guess. */
export function startMeasurements(data: ProfileData): Record<TapeKey, number> {
  const { sex, height, weight } = data;
  const { bodyFat } = assessBody({ ...data, neck: undefined, waist: undefined, hip: undefined });
  const typical = estimateMeasurements(sex, height, bodyFat, computeFfmi(weight, bodyFat, height));
  return {
    neck: data.neck ?? typical.neck,
    waist: savedWaist(data)?.cm ?? typical.waist,
    hip: data.hip ?? typical.hip,
  };
}
