import { Stack } from "expo-router";
import RootLayoutProvider from "@/components/RootLayoutProvider";
import { ScreenTracker } from "@/lib/analytics";

export default function RootLayout() {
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
