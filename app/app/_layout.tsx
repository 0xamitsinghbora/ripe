import useProfileStatus from "@/lib/hooks/useProfileStatus";
import { Redirect, Stack } from "expo-router";

export default function AppLayout() {
  const { hasCompletedOnboarding } = useProfileStatus();

  if (!hasCompletedOnboarding) {
    return <Redirect href="/onboarding" />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="paywall" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
    </Stack>
  );
}
