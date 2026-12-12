import { ProfileData } from "@/lib/db/types";

export type TapeMeasurements = Pick<ProfileData, "neck" | "waist" | "hip">;

type Params = {
  weight: number;
  height: number;
  age: number;
  sex: ProfileData["sex"];
} & TapeMeasurements;

const minBf = 5;
const maxBf = 55;

/**
 * US Navy tape formula (cm). Undefined when a measurement is missing or the
 * set can't belong to one body.
 */
export function navyBodyFat({ sex, height, neck, waist, hip }: Params): number | undefined {
  if (neck === undefined || waist === undefined) return undefined;
  const h = Math.log10(height * 100);
  let density: number;
  if (sex === "male") {
    if (waist <= neck) return undefined;
    density = 1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * h;
  } else {
    if (hip === undefined || waist + hip <= neck) return undefined;
    density = 1.29579 - 0.35004 * Math.log10(waist + hip - neck) + 0.221 * h;
  }
  const bodyFat = 495 / density - 450;
  return bodyFat >= 2 && bodyFat <= 65 ? bodyFat : undefined;
}

/** What an average body of this BMI carries (Deurenberg). */
export function bmiBodyFat({ weight, height, age, sex }: Omit<Params, keyof TapeMeasurements>) {
  const bmi = weight / (height * height);
  return 1.2 * bmi + 0.23 * age - (sex === "male" ? 10.8 : 0) - 5.4;
}

export function clampBodyFat(value: number) {
  return Math.max(minBf, Math.min(maxBf, value));
}

/**
 * Body fat from tape measurements when there are any, otherwise from BMI.
 * `assessBody` also weighs training and the picture the user picked.
 */
export default function estimateBodyFatPercentage(params: Params) {
  return clampBodyFat(navyBodyFat(params) ?? bmiBodyFat(params));
}
