import { round1 } from "@/shared/math";

/**
 * WHO Asian / ICMR BMI bands (Lancet 2004; ICMR 2009): health risk rises at a
 * lower BMI in Asian populations, so the cut-offs sit below the global ones.
 */
const BMI_BANDS: readonly { below: number; label: string }[] = [
  { below: 18.5, label: "Underweight" },
  { below: 23, label: "Normal weight" },
  { below: 25, label: "Overweight (Increased Risk)" },
  { below: 30, label: "Obese class I" },
];
const TOP_BAND_LABEL = "Obese class II";

/** BMI to one decimal, from weight in kg and height in cm. */
export function calculateBmi(weightKg: number, heightCm: number): number {
  if (weightKg <= 0 || heightCm <= 0) return 0;
  const heightM = heightCm / 100;
  return round1(weightKg / (heightM * heightM));
}

/** The BMI's band name under the Asian criteria. */
export function bmiLabel(bmi: number): string {
  return BMI_BANDS.find((band) => bmi < band.below)?.label ?? TOP_BAND_LABEL;
}
