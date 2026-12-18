import { useEffect } from "react";
import type { ErrorBoundaryProps } from "expo-router";
import { captureAnalyticsException, trackEvent } from "@/lib/analytics";
import ErrorFallback from "./ErrorFallback";

/**
 * expo-router's per-screen error boundary for risky screens (camera, meal):
 * export it from the route as `ErrorBoundary`. A crash there leaves the rest
 * of the app (tabs, an active workout) running.
 */
export default function ScreenErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    captureAnalyticsException(error, { boundary: "screen" });
    trackEvent("screen_error_caught", { boundary: "screen" });
  }, [error]);

  return <ErrorFallback onRetry={() => void retry()} />;
}
