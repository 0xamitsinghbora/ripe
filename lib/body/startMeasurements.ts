import assessBody, { getCurrentTrouser } from "@/shared/body/assessBody";
import estimateMeasurements from "@/lib/body/estimateMeasurements";
import type { TapeKey } from "@/lib/body/measurements";
import { computeFfmi } from "@/shared/nutrition/bodyProjection";
import { inToCm } from "@/lib/units/conversions";
import { formatMeasurement } from "@/lib/units/localization";
import type { MeasurementSystem, ProfileData } from "@/shared/domain";

export type WaistSource = "tape" | "jeans" | "setup" | "estimate";

export type WaistReading = {
  /** Waist in cm. For onboarding values, the inch size rounded to cm. */
  cm: number;
  source: Exclude<WaistSource, "estimate">;
};

/** Saved waist from a tape measurement or a current onboarding waist/jeans size. */
export function savedWaist(data: ProfileData): WaistReading | undefined {
  if (data.waist !== undefined) return { cm: data.waist, source: "tape" };
  const trouser = getCurrentTrouser(data);
  if (trouser !== undefined) {
    const isDirectWaist =
      data.trouser?.measured === true ||
      (data.sex === "female" && data.measurementSystem !== "imperial");
    return { cm: Math.round(inToCm(trouser)), source: isDirectWaist ? "setup" : "jeans" };
  }
  return undefined;
}

/** Formatted saved waist, e.g. "86 cm" (tape), "86 cm (jeans)", or "69 cm (est.)" (onboarding waist). */
export function formatSavedWaist(waist: WaistReading, system: MeasurementSystem | undefined): string {
  const formatted = formatMeasurement(waist.cm, system);
  if (waist.source === "jeans") return `${formatted} (jeans)`;
  if (waist.source === "setup") return `${formatted} (est.)`;
  return formatted;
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
