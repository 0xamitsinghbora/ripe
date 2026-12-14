import { Redirect } from "expo-router";
import { useProfile } from "@/lib/db/hooks";

export default function Index() {
  const { hasCompletedOnboarding } = useProfile();

  if (!hasCompletedOnboarding) {
    return <Redirect href="/onboarding" />;
  }

  return <Redirect href="/app" />;
}
