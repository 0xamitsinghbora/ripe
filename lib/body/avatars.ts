import type { ImageSourcePropType } from "react-native";
import type { MuscleLevel } from "@/lib/body/assessBody";
import type { PhysiqueArchetypeKey } from "@/lib/nutrition/bodyGoal";

type Img = ImageSourcePropType;
type Sex = "male" | "female";

export type FatKey = PhysiqueArchetypeKey;

export type Avatar = {
  key: string;
  source: Img;
};

/** Built by scripts/body/make_avatars.py (2 genders x 6 body-fat bands x 4 lifting levels = 48). */
const SOURCES: Record<Sex, Record<FatKey, Record<MuscleLevel, Img>>> = {
  male: {
    ultra_lean: {
      never: require("@/assets/images/digital_twin/goal_male_ultra_lean_never.jpg") as Img,
      beginner: require("@/assets/images/digital_twin/goal_male_ultra_lean_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_ultra_lean_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_ultra_lean_advanced.jpg") as Img,
    },
    lean: {
      never: require("@/assets/images/digital_twin/goal_male_lean_never.jpg") as Img,
      beginner: require("@/assets/images/digital_twin/goal_male_lean_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_lean_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_lean_advanced.jpg") as Img,
    },
    fit: {
      never: require("@/assets/images/digital_twin/goal_male_fit_never.jpg") as Img,
      beginner: require("@/assets/images/digital_twin/goal_male_fit_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_fit_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_fit_advanced.jpg") as Img,
    },
    average: {
      never: require("@/assets/images/digital_twin/goal_male_average_never.jpg") as Img,
      beginner: require("@/assets/images/digital_twin/goal_male_average_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_average_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_average_advanced.jpg") as Img,
    },
    obese: {
      never: require("@/assets/images/digital_twin/goal_male_obese_never.jpg") as Img,
      beginner: require("@/assets/images/digital_twin/goal_male_obese_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_obese_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_obese_advanced.jpg") as Img,
    },
    severely_obese: {
      never: require("@/assets/images/digital_twin/goal_male_severely_obese_never.jpg") as Img,
      beginner: require("@/assets/images/digital_twin/goal_male_severely_obese_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_severely_obese_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_severely_obese_advanced.jpg") as Img,
    },
  },
  female: {
    ultra_lean: {
      never: require("@/assets/images/digital_twin/goal_female_ultra_lean_never.jpg") as Img,
      beginner: require("@/assets/images/digital_twin/goal_female_ultra_lean_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_ultra_lean_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_ultra_lean_advanced.jpg") as Img,
    },
    lean: {
      never: require("@/assets/images/digital_twin/goal_female_lean_never.jpg") as Img,
      beginner: require("@/assets/images/digital_twin/goal_female_lean_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_lean_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_lean_advanced.jpg") as Img,
    },
    fit: {
      never: require("@/assets/images/digital_twin/goal_female_fit_never.jpg") as Img,
      beginner: require("@/assets/images/digital_twin/goal_female_fit_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_fit_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_fit_advanced.jpg") as Img,
    },
    average: {
      never: require("@/assets/images/digital_twin/goal_female_average_never.jpg") as Img,
      beginner: require("@/assets/images/digital_twin/goal_female_average_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_average_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_average_advanced.jpg") as Img,
    },
    obese: {
      never: require("@/assets/images/digital_twin/goal_female_obese_never.jpg") as Img,
      beginner: require("@/assets/images/digital_twin/goal_female_obese_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_obese_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_obese_advanced.jpg") as Img,
    },
    severely_obese: {
      never: require("@/assets/images/digital_twin/goal_female_severely_obese_never.jpg") as Img,
      beginner: require("@/assets/images/digital_twin/goal_female_severely_obese_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_severely_obese_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_severely_obese_advanced.jpg") as Img,
    },
  },
};

export function getAvatar(sex: Sex, fat: FatKey, muscle: MuscleLevel): Avatar {
  return { key: `${sex}-${fat}-${muscle}`, source: SOURCES[sex][fat][muscle] };
}
