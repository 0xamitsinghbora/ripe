import type { ImageSourcePropType } from "react-native";
import type { CoachPortraitKey } from "./persona";

type Img = ImageSourcePropType;

/** Stylized 3D digital-twin portraits for Indian coaches by gender. */
const PORTRAITS: Record<CoachPortraitKey, Img> = {
  south_asian_female: require("@/assets/images/coaches/south_asian_female.jpg") as Img,
  south_asian_male: require("@/assets/images/coaches/south_asian_male.jpg") as Img,
};

export function getCoachPortrait(key: CoachPortraitKey): Img {
  return PORTRAITS[key];
}
