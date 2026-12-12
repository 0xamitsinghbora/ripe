import { useEffect } from "react";
import type { ErrorBoundaryProps } from "expo-router";
import { captureCrashException } from "@/lib/monitoring/sentry";
import ErrorFallback from "./ErrorFallback";

/**
 * expo-router's per-screen error boundary for risky screens (camera, meal):
 * export it from the route as `ErrorBoundary`. A crash there leaves the rest
 * of the app (tabs, an active workout) running.
 */
export default function ScreenErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    captureCrashException(error, "screen_error_boundary");
  }, [error]);
  return <ErrorFallback onRetry={() => void retry()} />;
}
