import type { ReactNode } from "react";
import { PostHogProvider } from "posthog-react-native";
import { getPostHogClient } from "@/lib/analytics";
import { useAnalyticsSync } from "@/lib/analytics/useAnalyticsSync";
import { useScreenTracking } from "@/lib/analytics/useScreenTracking";

function AnalyticsLifecycle() {
  useScreenTracking();
  useAnalyticsSync();
  return null;
}

export default function AnalyticsProvider({ children }: { children: ReactNode }) {
  const client = getPostHogClient();

  if (!client) {
    return (
      <>
        <AnalyticsLifecycle />
        {children}
      </>
    );
  }

  return (
    <PostHogProvider
      client={client}
      autocapture={{
        captureScreens: false,
        captureTouches: false,
      }}
    >
      <AnalyticsLifecycle />
      {children}
    </PostHogProvider>
  );
}
