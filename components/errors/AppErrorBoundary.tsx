import type { ReactNode } from "react";
import { Sentry } from "@/lib/monitoring/sentry";
import ErrorFallback from "./ErrorFallback";

/**
 * Catches a render error anywhere below it, reports it to Sentry and shows a
 * retry screen instead of a blank app. Retry re-renders the tree; the user's
 * data is in storage, so nothing logged is lost.
 */
export default function AppErrorBoundary({ children }: { children: ReactNode }) {
  return (
    <Sentry.ErrorBoundary fallback={(props) => <ErrorFallback onRetry={() => { props.resetError(); }} />}>
      {children}
    </Sentry.ErrorBoundary>
  );
}
