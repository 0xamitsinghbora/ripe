import { profilesConfig } from "@/config/profilesConfig";
import { ProfileData } from "@/lib/db/types";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import Optional from "@/lib/typescript/optional";
import React, { createContext, useCallback, useContext, useState } from "react";

export type OnboardingData = Optional<
  ProfileData,
  | "sex"
  | "activityLevel"
  | "resistanceTrainingExperience"
  | "goal"
>;

/**
 * Answers a wheel or ruler always shows a value for, so a tap must confirm
 * them. Waist and event date count as answered after "I'm not sure" / "No
 * fixed date yet" too, so going Back doesn't save the wheel's value over
 * that answer (ISS-004).
 */
export type PickedField = "birthYear" | "height" | "weight" | "waist" | "eventDate";
export type Picked = Partial<Record<PickedField, true>>;

const ALL_PICKED: Picked = { birthYear: true, height: true, weight: true, waist: true, eventDate: true };

/** How the height wheel is shown; height itself is kept in metres. */
export type HeightUnit = "cm" | "ft_in";

export type OnboardingContextValue = {
  data: OnboardingData;
  /**
   * Which of those the user has set. A new user starts with none, so the
   * starting values (a typical height, say) are never taken as their answer.
   */
  picked: Picked;
  markPicked: (field: PickedField) => void;
  /** Someone with a saved profile (changing their goal) has answered them all. */
  markAllPicked: () => void;
  setData: React.Dispatch<React.SetStateAction<OnboardingData>>;
  hasCreatedPlan: boolean;
  setHasCreatedPlan: React.Dispatch<React.SetStateAction<boolean>>;
  /**
   * The current step holds typed input that can't be saved (a weight out of
   * range, say). Next stays disabled until it is fixed.
   */
  hasInvalidInput: boolean;
  setHasInvalidInput: React.Dispatch<React.SetStateAction<boolean>>;
  /** The height unit picked, kept here so going Back shows it again (ISS-004). */
  heightUnit: HeightUnit | undefined;
  setHeightUnit: React.Dispatch<React.SetStateAction<HeightUnit | undefined>>;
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
  const [hasInvalidInput, setHasInvalidInput] = useState(false);
  const [heightUnit, setHeightUnit] = useState<HeightUnit>();
  const [picked, setPicked] = useState<Picked>(() => (getProfile().data ? ALL_PICKED : {}));
  const markPicked = useCallback((field: PickedField) => {
    setPicked((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  }, []);
  const markAllPicked = useCallback(() => {
    setPicked(ALL_PICKED);
  }, []);

  return (
    <OnboardingContext.Provider
      value={{
        data,
        setData,
        picked,
        markPicked,
        markAllPicked,
        hasCreatedPlan,
        setHasCreatedPlan,
        hasInvalidInput,
        setHasInvalidInput,
        heightUnit,
        setHeightUnit,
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
