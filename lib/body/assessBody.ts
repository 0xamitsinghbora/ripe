import type { ProfileData } from "@/lib/db/types";
import type { PhysiqueArchetypeKey } from "@/lib/nutrition/bodyGoal";
import { bmiBodyFat, clampBodyFat, navyBodyFat } from "@/lib/nutrition/estimateBodyFatPercentage";
import getAge from "@/lib/utils/getAge";

export type MuscleLevel = "never" | "beginner" | "intermediate" | "advanced";
export type LookKey = NonNullable<ProfileData["look"]>["key"];

export const MUSCLE_LEVELS: MuscleLevel[] = ["never", "beginner", "intermediate", "advanced"];

/**
 * Muscle above a typical untrained body of the same build, kg per m² of height,
 * that each level carries.
 */
export const LEVEL_MUSCLE: Record<ProfileData["sex"], Record<MuscleLevel, number>> = {
  male: { never: 0, beginner: 0.15, intermediate: 1.4, advanced: 2.3 },
  female: { never: 0, beginner: 0.08, intermediate: 0.7, advanced: 1.2 },
};

/** Body fat each picture stands for, percent — aligned with PHYSIQUE_ARCHETYPES. */
export const LOOK_BANDS: Record<ProfileData["sex"], Record<LookKey, [number, number]>> = {
  male: {
    ultra_lean: [5, 10],
    lean: [10, 15],
    fit: [15, 20],
    average: [20, 25],
    obese: [25, 35],
    severely_obese: [35, 60],
  },
  female: {
    ultra_lean: [14, 20],
    lean: [20, 22],
    fit: [22, 26],
    average: [26, 32],
    obese: [32, 40],
    severely_obese: [40, 60],
  },
};

/** The picture a body fat percentage belongs to. */
export function getLookForFat(sex: ProfileData["sex"], bodyFat: number): PhysiqueArchetypeKey {
  if (sex === "male") {
    if (bodyFat < LOOK_BANDS.male.ultra_lean[1]) return "ultra_lean";
    if (bodyFat < LOOK_BANDS.male.lean[1]) return "lean";
    if (bodyFat < LOOK_BANDS.male.fit[1]) return "fit";
    if (bodyFat < LOOK_BANDS.male.average[1]) return "average";
    return bodyFat < LOOK_BANDS.male.obese[1] ? "obese" : "severely_obese";
  }
  if (bodyFat < LOOK_BANDS.female.ultra_lean[1]) return "ultra_lean";
  if (bodyFat < LOOK_BANDS.female.lean[1]) return "lean";
  if (bodyFat < LOOK_BANDS.female.fit[1]) return "fit";
  if (bodyFat < LOOK_BANDS.female.average[1]) return "average";
  return bodyFat < LOOK_BANDS.female.obese[1] ? "obese" : "severely_obese";
}

// Years of lifting are self-reported, so they count for only part of the muscle
// they usually bring.
const TRAINING_TRUST = 0.7;
// How much a picture pulls the estimate.
// Lifters most: BMI tells least about them.
const LOOK_WEIGHT = { tape: 0.35, bmi: 0.7, bmiLifter: 0.85 };
// Share of a weight change that is fat.
const FAT_SHARE = 0.75;
// Half-width of the range, percentage points.
const SPREAD = { tape: 3, look: 4, bmi: 6 };
// A picture goes stale once weight has moved this much.
const LOOK_WEIGHT_CHANGE = 0.05;
// Most of the way to a level counts as that level.
const LEVEL_SHARE = 0.85;

export type BodyFacts = Pick<
  ProfileData,
  "birthDate" | "height" | "weight" | "resistanceTrainingExperience" | "neck" | "waist" | "hip" | "look" | "tapeWeight"
> & { sex?: ProfileData["sex"] };

export type BodyAssessment = {
  age: number;
  /** Best estimate, percent. */
  bodyFat: number;
  low: number;
  high: number;
  source: "tape" | "look" | "bmi";
  /** Muscle on the body today, judged from the body rather than from years of lifting. */
  muscle: MuscleLevel;
  /** Muscle above an untrained body, kg/m² of height. */
  extraMuscle: number;
  /** New or never-lifted lifters build muscle faster. */
  isNewLifter: boolean;
};

export function getExperience(experience?: string): MuscleLevel {
  if (experience === "none" || experience === "never") return "never";
  if (experience === "advanced" || experience === "intermediate") return experience;
  return "beginner";
}

/** The picture the user picked, while it still describes them. */
export function getCurrentLook(data: BodyFacts): LookKey | undefined {
  const { look, weight } = data;
  if (!look || Math.abs(weight - look.weight) > look.weight * LOOK_WEIGHT_CHANGE) return undefined;
  return look.key;
}

/** What the body is made of today, from whatever the user has told us. */
export default function assessBody(data: BodyFacts): BodyAssessment {
  const { weight, height } = data;
  const sex = data.sex ?? "male";
  const age = getAge(new Date(data.birthDate));
  const bmi = weight / (height * height);
  const levels = LEVEL_MUSCLE[sex];
  const experience = getExperience(data.resistanceTrainingExperience);

  // BMI takes muscle for fat, so remove what training usually adds.
  const typical = bmiBodyFat({ weight, height, age, sex });
  const trained = typical - (100 * levels[experience] * TRAINING_TRUST) / bmi;
  const measured = navyBodyFat({ sex, height, weight, age, neck: data.neck, waist: data.waist, hip: data.hip });
  // Weight changed since the tape came out: most of the change is fat.
  const tapeWeight = data.tapeWeight ?? weight;
  const tape =
    measured === undefined
      ? undefined
      : ((measured / 100) * tapeWeight + (weight - tapeWeight) * FAT_SHARE) / weight * 100;
  const base = clampBodyFat(tape ?? trained);

  let bodyFat = base;
  let spread = tape === undefined ? SPREAD.bmi : SPREAD.tape;
  const look = getCurrentLook(data);
  if (look) {
    // A picture covers a band: inside it, it agrees; outside, it pulls.
    const [min, max] = LOOK_BANDS[sex][look];
    const lookWeight =
      tape !== undefined
        ? LOOK_WEIGHT.tape
        : experience === "never" || experience === "beginner"
          ? LOOK_WEIGHT.bmi
          : LOOK_WEIGHT.bmiLifter;
    const pull = Math.max(min, Math.min(max, base)) - base;
    bodyFat = clampBodyFat(base + pull * lookWeight);
    spread = (tape === undefined ? SPREAD.look : SPREAD.tape) + Math.abs(pull) * 0.3;
  }

  // Leaner than an untrained body this heavy means more muscle. One body can't
  // be told from another that closely, so stay near what training explains.
  const nextLevel = MUSCLE_LEVELS[Math.min(MUSCLE_LEVELS.indexOf(experience) + 1, MUSCLE_LEVELS.length - 1)];
  const extraMuscle = Math.max(
    0,
    Math.min(levels[nextLevel], ((typical - bodyFat) / 100) * bmi),
  );
  const muscle: MuscleLevel =
    extraMuscle >= levels.advanced * LEVEL_SHARE
      ? "advanced"
      : extraMuscle >= levels.intermediate * LEVEL_SHARE
        ? "intermediate"
        : experience === "never" && extraMuscle < levels.intermediate * LEVEL_SHARE
          ? "never"
          : "beginner";

  return {
    age,
    bodyFat,
    low: clampBodyFat(bodyFat - spread),
    high: clampBodyFat(bodyFat + spread),
    source: tape !== undefined ? "tape" : look ? "look" : "bmi",
    muscle,
    extraMuscle,
    isNewLifter: experience === "never" || experience === "beginner",
  };
}
