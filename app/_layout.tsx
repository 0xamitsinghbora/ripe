import { Stack } from "expo-router";
import RootLayoutProvider from "@/components/RootLayoutProvider";
import { initAppSentry, wrapWithSentry } from "@/lib/analytics/sentry";

initAppSentry();

function RootLayout() {
  return (
    <RootLayoutProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="app" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="auth/callback" />
      </Stack>
    </RootLayoutProvider>
  );
}

export default wrapWithSentry(RootLayout);
