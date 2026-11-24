import { NutritionProfileData } from "@/lib/db/types";

type Params = {
  activityLevel: NutritionProfileData["activityLevel"];
};

const neatMap: Record<NutritionProfileData["activityLevel"], number> = {
  sedentary: 1.25,
  lightly_active: 1.35,
  moderately_active: 1.45,
  very_active: 1.65,
};

export default function getNeatMultiplier({ activityLevel }: Params) {
  return neatMap[activityLevel];
}
