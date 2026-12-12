import OnboardingContextProvider from "@/context/OnboardingContext";
import useProfileStatus from "@/lib/hooks/useProfileStatus";
import { Redirect, Stack } from "expo-router";
import { useState } from "react";

export default function OnboardingLayout() {
  const { hasCompletedOnboarding } = useProfileStatus();
  // Only someone who arrives already onboarded is sent on. When onboarding
  // finishes here, Onboarding navigates itself (to the paywall or the app);
  // redirecting as well would race it and could skip the paywall.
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
