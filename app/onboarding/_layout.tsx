import OnboardingContextProvider from "@/context/OnboardingContext";
import useProfileStatus from "@/lib/hooks/useProfileStatus";
import { Redirect, Stack } from "expo-router";

export default function OnboardingLayout() {
  const { hasCompletedOnboarding } = useProfileStatus();

  if (hasCompletedOnboarding) {
    return <Redirect href="/app" />;
  }

  return (
    <OnboardingContextProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </OnboardingContextProvider>
  );
}
