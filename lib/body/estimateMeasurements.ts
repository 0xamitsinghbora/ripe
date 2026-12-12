type Sex = "male" | "female";

export type BodyMeasurements = { neck: number; waist: number; hip: number };

/**
 * Tape measurements (cm) that fit a body, for people who haven't measured.
 * Neck and hips come from typical proportions; the waist is the US Navy
 * body-fat formula solved backwards.
 */
export default function estimateMeasurements(
  sex: Sex,
  heightM: number,
  bodyFat: number,
  ffmi: number,
): BodyMeasurements {
  const h = heightM * 100;
  const density = 495 / (bodyFat + 450);
  const round = (v: number) => Math.round(v);
  if (sex === "male") {
    const neck = 0.213 * h + (ffmi - 19) * 0.8;
    const girth = 10 ** ((1.0324 + 0.15456 * Math.log10(h) - density) / 0.19077);
    return { neck: round(neck), waist: round(girth + neck), hip: round(0.53 * h + (bodyFat - 18) * 0.5) };
  }
  const neck = 0.19 * h + (ffmi - 15.5) * 0.5;
  const hip = 0.58 * h + (bodyFat - 28) * 0.7;
  const girth = 10 ** ((1.29579 + 0.221 * Math.log10(h) - density) / 0.35004);
  return { neck: round(neck), waist: round(girth + neck - hip), hip: round(hip) };
}
