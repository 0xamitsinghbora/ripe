import type { ReactNode } from "react";
import { useAnalyticsSync } from "@/lib/analytics/useAnalyticsSync";
import { useScreenTracking } from "@/lib/analytics/useScreenTracking";

function AnalyticsLifecycle() {
  useScreenTracking();
  useAnalyticsSync();
  return null;
}

/**
 * No PostHogProvider: nothing reads its context, and adding it when someone
 * turns statistics on would remount the whole app.
 */
export default function AnalyticsProvider({ children }: { children: ReactNode }) {
  return (
    <>
      <AnalyticsLifecycle />
      {children}
    </>
  );
}
