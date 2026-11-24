import { profilesConfig } from "@/config/profilesConfig";
import { ProfileData } from "@/lib/db/types";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import Optional from "@/lib/typescript/optional";
import React, { createContext, useContext, useState } from "react";

export type OnboardingData = Optional<
  ProfileData,
  | "sex"
  | "activityLevel"
  | "resistanceTrainingExperience"
  | "goal"
>;

export type OnboardingContextValue = {
  data: OnboardingData;
  setData: React.Dispatch<React.SetStateAction<OnboardingData>>;
  hasCreatedPlan: boolean;
  setHasCreatedPlan: React.Dispatch<React.SetStateAction<boolean>>;
};

const OnboardingContext = createContext<OnboardingContextValue | undefined>(
  undefined
);

type Props = {
  children: React.ReactNode;
};

export default function OnboardingContextProvider({ children }: Props) {
  const [data, setData] = useState<OnboardingData>(
    () => getProfile().data ?? profilesConfig.defaultDataValues
  );
  const [hasCreatedPlan, setHasCreatedPlan] = useState(false);

  return (
    <OnboardingContext.Provider
      value={{
        data,
        setData,
        hasCreatedPlan,
        setHasCreatedPlan,
      }}
    >
      {children}
    </OnboardingContext.Provider>
  );
}

export function useOnboardingContext() {
  const context = useContext(OnboardingContext);
  if (context === undefined) {
    throw new Error(
      "useOnboardingContext must be used within an OnboardingContextProvider"
    );
  }
  return context;
}

const requiredFields: (keyof ProfileData)[] = [
  "measurementSystem",
  "sex",
  "birthDate",
  "activityLevel",
  "height",
  "weight",
  "goal",
  "targetWeight",
  "weightChangeRate",
];

const hasValue = <T,>(value: T | undefined | null): value is T => {
  return value !== undefined && value !== null;
};

export function isOnboardingDataComplete(
  data: OnboardingData
): data is ProfileData {
  return requiredFields.every((field) => hasValue(data[field]));
}
