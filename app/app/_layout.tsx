import useProfileStatus from "@/lib/hooks/useProfileStatus";
import useNotificationRoutes from "@/lib/notifications/useNotificationRoutes";
import { Redirect, Stack } from "expo-router";

export default function AppLayout() {
  const { hasCompletedOnboarding } = useProfileStatus();
  useNotificationRoutes(hasCompletedOnboarding);

  if (!hasCompletedOnboarding) {
    return <Redirect href="/onboarding" />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="paywall" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
    </Stack>
  );
}
