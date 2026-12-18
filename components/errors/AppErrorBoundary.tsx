import { Component, type ErrorInfo, type ReactNode } from "react";
import { captureAnalyticsException, trackEvent } from "@/lib/analytics";
import ErrorFallback from "./ErrorFallback";

type State = { hasError: boolean };

/**
 * Catches a render error anywhere below it and shows a retry screen instead of
 * a blank app. Retry re-renders the tree; the user's data is in storage, so
 * nothing logged is lost.
 */
export default class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    captureAnalyticsException(error, {
      boundary: "app",
      component_stack: info.componentStack,
    });
    trackEvent("screen_error_caught", { boundary: "app" });
  }

  render() {
    if (this.state.hasError) {
      return (
        <ErrorFallback
          onRetry={() => {
            this.setState({ hasError: false });
          }}
        />
      );
    }
    return this.props.children;
  }
}
