import { OnboardingData } from "@/context/OnboardingContext";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import { Profile } from "@/lib/db/types";
import { getUserLocaleInfo } from "@/lib/units/localization";

type ProfilesConfig = {
  defaultValues: Pick<Profile, "targets" | "hasCompletedOnboarding">;
  defaultDataValues: OnboardingData;
};

export function getDefaultProfileData(countryCode?: string): OnboardingData {
  const localeInfo = getUserLocaleInfo(countryCode);
  const isImperial = localeInfo.measurementSystem === "imperial";

  return {
    country: localeInfo.countryCode,
    measurementSystem: localeInfo.measurementSystem,
    birthDate: new Date(2000, 6, 15).getTime(),
    height: localeInfo.defaultHeight,
    weight: localeInfo.defaultWeight,
    targetWeight: localeInfo.defaultWeight,
    weightChangeRate: isImperial ? 0.45 : 0.5,
    resistanceTrainingExperience: "beginner",
  } as OnboardingData;
}

export const profilesConfig: ProfilesConfig = {
  defaultValues: {
    targets: {
      calories: macrosToKcal({ carbs: 200, protein: 150, fat: 80 }),
      carbs: 200,
      protein: 150,
      fat: 80,
    },
    hasCompletedOnboarding: false,
  },
  get defaultDataValues(): OnboardingData {
    return getDefaultProfileData();
  },
};
