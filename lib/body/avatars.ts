import type { ImageSourcePropType } from "react-native";
import { getExperience, getLookForFat, type MuscleLevel } from "@/shared/body/assessBody";
import { UNDERWEIGHT_BMI } from "@/shared/nutrition/bodyProjection";
import type { PhysiqueArchetypeKey } from "@/shared/domain";

type Img = ImageSourcePropType;
type Sex = "male" | "female";

type FatKey = PhysiqueArchetypeKey;

type Avatar = {
  key: string;
  source: Img;
};

/** 2 genders x 6 body-fat bands x 4 lifting levels = 48. */
const SOURCES: Record<Sex, Record<FatKey, Record<MuscleLevel, Img>>> = {
  male: {
    ultra_lean: {
      never: require("@/assets/images/digital_twin/goal_male_ultra_lean_never.webp") as Img,
      beginner: require("@/assets/images/digital_twin/goal_male_ultra_lean_beginner.webp") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_ultra_lean_intermediate.webp") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_ultra_lean_advanced.webp") as Img,
    },
    lean: {
      never: require("@/assets/images/digital_twin/goal_male_lean_never.webp") as Img,
      beginner: require("@/assets/images/digital_twin/goal_male_lean_beginner.webp") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_lean_intermediate.webp") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_lean_advanced.webp") as Img,
    },
    fit: {
      never: require("@/assets/images/digital_twin/goal_male_fit_never.webp") as Img,
      beginner: require("@/assets/images/digital_twin/goal_male_fit_beginner.webp") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_fit_intermediate.webp") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_fit_advanced.webp") as Img,
    },
    average: {
      never: require("@/assets/images/digital_twin/goal_male_average_never.webp") as Img,
      beginner: require("@/assets/images/digital_twin/goal_male_average_beginner.webp") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_average_intermediate.webp") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_average_advanced.webp") as Img,
    },
    obese: {
      never: require("@/assets/images/digital_twin/goal_male_obese_never.webp") as Img,
      beginner: require("@/assets/images/digital_twin/goal_male_obese_beginner.webp") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_obese_intermediate.webp") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_obese_advanced.webp") as Img,
    },
    severely_obese: {
      never: require("@/assets/images/digital_twin/goal_male_severely_obese_never.webp") as Img,
      beginner: require("@/assets/images/digital_twin/goal_male_severely_obese_beginner.webp") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_severely_obese_intermediate.webp") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_severely_obese_advanced.webp") as Img,
    },
  },
  female: {
    ultra_lean: {
      never: require("@/assets/images/digital_twin/goal_female_ultra_lean_never.webp") as Img,
      beginner: require("@/assets/images/digital_twin/goal_female_ultra_lean_beginner.webp") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_ultra_lean_intermediate.webp") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_ultra_lean_advanced.webp") as Img,
    },
    lean: {
      never: require("@/assets/images/digital_twin/goal_female_lean_never.webp") as Img,
      beginner: require("@/assets/images/digital_twin/goal_female_lean_beginner.webp") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_lean_intermediate.webp") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_lean_advanced.webp") as Img,
    },
    fit: {
      never: require("@/assets/images/digital_twin/goal_female_fit_never.webp") as Img,
      beginner: require("@/assets/images/digital_twin/goal_female_fit_beginner.webp") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_fit_intermediate.webp") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_fit_advanced.webp") as Img,
    },
    average: {
      never: require("@/assets/images/digital_twin/goal_female_average_never.webp") as Img,
      beginner: require("@/assets/images/digital_twin/goal_female_average_beginner.webp") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_average_intermediate.webp") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_average_advanced.webp") as Img,
    },
    obese: {
      never: require("@/assets/images/digital_twin/goal_female_obese_never.webp") as Img,
      beginner: require("@/assets/images/digital_twin/goal_female_obese_beginner.webp") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_obese_intermediate.webp") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_obese_advanced.webp") as Img,
    },
    severely_obese: {
      never: require("@/assets/images/digital_twin/goal_female_severely_obese_never.webp") as Img,
      beginner: require("@/assets/images/digital_twin/goal_female_severely_obese_beginner.webp") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_severely_obese_intermediate.webp") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_severely_obese_advanced.webp") as Img,
    },
  },
};

export function getAvatar(sex: Sex, fat: FatKey, muscle: MuscleLevel): Avatar {
  return { key: `${sex}-${fat}-${muscle}`, source: SOURCES[sex][fat][muscle] };
}

export function getTwinAsset(
  sex: Sex,
  bodyFat = 22,
  trainingExp?: "none" | "never" | "beginner" | "intermediate" | "advanced",
  bmi?: number
) {
  const stage = getExperience(trainingExp);
  const archetype = getLookForFat(sex, bodyFat);
  const isThin =
    bmi !== undefined &&
    bmi < UNDERWEIGHT_BMI &&
    archetype !== "average" &&
    archetype !== "obese" &&
    archetype !== "severely_obese";
  return getAvatar(sex, isThin ? "ultra_lean" : archetype, isThin ? "never" : stage).source;
}
