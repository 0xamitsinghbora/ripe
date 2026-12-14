import type { ErrorBoundaryProps } from "expo-router";
import ErrorFallback from "./ErrorFallback";

/**
 * expo-router's per-screen error boundary for risky screens (camera, meal):
 * export it from the route as `ErrorBoundary`. A crash there leaves the rest
 * of the app (tabs, an active workout) running.
 */
export default function ScreenErrorBoundary({ retry }: ErrorBoundaryProps) {
  return <ErrorFallback onRetry={() => void retry()} />;
}
