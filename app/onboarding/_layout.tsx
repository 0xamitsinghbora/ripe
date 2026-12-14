import OnboardingContextProvider from "@/context/OnboardingContext";
import { useProfile } from "@/lib/db/hooks";
import { Redirect, Stack } from "expo-router";
import { useState } from "react";

export default function OnboardingLayout() {
  const { hasCompletedOnboarding } = useProfile();
  // Only someone who arrives already onboarded is sent on. When onboarding
  // finishes here, Onboarding navigates itself to the app; redirecting as well
  // would race it.
  const [wasCompletedOnArrival] = useState(hasCompletedOnboarding);

  if (wasCompletedOnArrival) {
    return <Redirect href="/app" />;
  }

  return (
    <OnboardingContextProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </OnboardingContextProvider>
  );
}
