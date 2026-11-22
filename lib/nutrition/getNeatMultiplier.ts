import { NutritionProfileData } from "@/lib/db/types";

type Params = {
  activityLevel: NutritionProfileData["activityLevel"];
};

const neatMap: Record<NutritionProfileData["activityLevel"], number> = {
  low: 1.25,
  medium: 1.45,
  high: 1.65,
};

export default function getNeatMultiplier({ activityLevel }: Params) {
  return neatMap[activityLevel];
}
