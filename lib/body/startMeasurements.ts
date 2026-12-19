import assessBody from "@/lib/body/assessBody";
import estimateMeasurements from "@/lib/body/estimateMeasurements";
import type { TapeKey } from "@/lib/body/measurements";
import { computeFfmi } from "@/lib/nutrition/bodyProjection";
import type { ProfileData } from "@/shared/domain";

/** The last measurements, with typical ones for this body where there are none. */
export function startMeasurements(data: ProfileData): Record<TapeKey, number> {
  const { sex, height, weight } = data;
  const { bodyFat } = assessBody({ ...data, neck: undefined, waist: undefined, hip: undefined });
  const typical = estimateMeasurements(sex, height, bodyFat, computeFfmi(weight, bodyFat, height));
  return {
    neck: data.neck ?? typical.neck,
    waist: data.waist ?? typical.waist,
    hip: data.hip ?? typical.hip,
  };
}
