import { profilesConfig } from "@/config/profilesConfig";
import { ProfileData, Targets } from "@/lib/db/types";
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
  hasMeasuringTape: boolean | undefined;
  setHasMeasuringTape: React.Dispatch<React.SetStateAction<boolean | undefined>>;
  hasCreatedPlan: boolean;
  setHasCreatedPlan: React.Dispatch<React.SetStateAction<boolean>>;
  targets: Targets;
  setTargets: React.Dispatch<React.SetStateAction<Targets>>;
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
  const [hasMeasuringTape, setHasMeasuringTape] = useState<boolean | undefined>(undefined);
  const [hasCreatedPlan, setHasCreatedPlan] = useState(false);
  const [targets, setTargets] = useState<Targets>(
    profilesConfig.defaultValues.targets
  );

  return (
    <OnboardingContext.Provider
      value={{
        data,
        setData,
        hasMeasuringTape,
        setHasMeasuringTape,
        hasCreatedPlan,
        setHasCreatedPlan,
        targets,
        setTargets,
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
