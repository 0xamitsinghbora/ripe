import type { ImageSourcePropType } from "react-native";
import type { MuscleLevel } from "@/lib/body/assessBody";
import type { PhysiqueArchetypeKey } from "@/lib/nutrition/bodyGoal";

type Img = ImageSourcePropType;
type Sex = "male" | "female";

/** `thin` is the picture for underweight bodies. */
export type FatKey = PhysiqueArchetypeKey | "thin";

export type Avatar = {
  key: string;
  source: Img;
};

/** Built by scripts/body/make_avatars.py. */
const SOURCES: Record<Sex, Record<FatKey, Record<MuscleLevel, Img>>> = {
  male: {
    thin: {
      beginner: require("@/assets/images/digital_twin/goal_male_thin.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_thin.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_thin.jpg") as Img,
    },
    lean: {
      beginner: require("@/assets/images/digital_twin/goal_male_lean_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_lean_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_lean_advanced.jpg") as Img,
    },
    fit: {
      beginner: require("@/assets/images/digital_twin/goal_male_fit_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_fit_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_fit_advanced.jpg") as Img,
    },
    average: {
      beginner: require("@/assets/images/digital_twin/goal_male_average_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_average_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_average_advanced.jpg") as Img,
    },
    obese: {
      beginner: require("@/assets/images/digital_twin/goal_male_obese_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_male_obese_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_male_obese_advanced.jpg") as Img,
    },
  },
  female: {
    thin: {
      beginner: require("@/assets/images/digital_twin/goal_female_thin.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_thin.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_thin.jpg") as Img,
    },
    lean: {
      beginner: require("@/assets/images/digital_twin/goal_female_lean_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_lean_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_lean_advanced.jpg") as Img,
    },
    fit: {
      beginner: require("@/assets/images/digital_twin/goal_female_fit_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_fit_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_fit_advanced.jpg") as Img,
    },
    average: {
      beginner: require("@/assets/images/digital_twin/goal_female_average_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_average_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_average_advanced.jpg") as Img,
    },
    obese: {
      beginner: require("@/assets/images/digital_twin/goal_female_obese_beginner.jpg") as Img,
      intermediate: require("@/assets/images/digital_twin/goal_female_obese_intermediate.jpg") as Img,
      advanced: require("@/assets/images/digital_twin/goal_female_obese_advanced.jpg") as Img,
    },
  },
};

export function getAvatar(sex: Sex, fat: FatKey, muscle: MuscleLevel): Avatar {
  return { key: `${sex}-${fat}-${muscle}`, source: SOURCES[sex][fat][muscle] };
}
