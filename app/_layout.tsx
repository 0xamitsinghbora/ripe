// Initializes Sentry before anything else renders, so startup errors are caught.
import { navigationIntegration, Sentry } from "@/lib/monitoring/sentry";
import { useEffect } from "react";
import { Stack, useNavigationContainerRef } from "expo-router";
import RootLayoutProvider from "@/components/RootLayoutProvider";
import { ScreenTracker } from "@/lib/analytics";
import { backfillAminoAcids } from "@/lib/db/repositories/mealRepository";

function RootLayout() {
  const navigationRef = useNavigationContainerRef();

  useEffect(() => {
    backfillAminoAcids();
  }, []);

  useEffect(() => {
    navigationIntegration.registerNavigationContainer(navigationRef);
  }, [navigationRef]);

  return (
    <RootLayoutProvider>
      <ScreenTracker />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="app" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="sign-in" />
      </Stack>
    </RootLayoutProvider>
  );
}

export default Sentry.wrap(RootLayout);
