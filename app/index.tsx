import { Redirect } from "expo-router";
import useProfileStatus from "@/lib/hooks/useProfileStatus";

export default function Index() {
  const { hasCompletedOnboarding } = useProfileStatus();

  if (!hasCompletedOnboarding) {
    return <Redirect href="/onboarding" />;
  }

  return <Redirect href="/app" />;
}
