import Constants from "expo-constants";
import * as Sentry from "@sentry/react-native";
import { isRunningInExpoGo } from "expo";

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;

const dsn = extra.sentryDsn ?? "";

/** False when no Sentry DSN was set at build time: nothing is sent. */
export const crashReportingEnabled = dsn.length > 0;

/** Connects Sentry's navigation spans to expo-router (see app/_layout.tsx). */
export const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: !isRunningInExpoGo(),
});

/**
 * Crash reporting: JS errors, native crashes and ANRs, with stack traces
 * symbolicated from the source maps EAS uploads at build time.
 *
 * Privacy: no default PII (IP, cookies, request bodies) and no session
 * replay here (PostHog does replay). Users are tagged by opaque account id
 * only; the email never reaches Sentry.
 */
Sentry.init({
  dsn: crashReportingEnabled ? dsn : undefined,
  enabled: crashReportingEnabled,
  environment: __DEV__ ? "development" : "production",
  sendDefaultPii: false,
  enableNativeFramesTracking: !isRunningInExpoGo(),
  tracesSampleRate: __DEV__ ? 1.0 : 0.2,
  integrations: [navigationIntegration],
});

export function setCrashUser(accountId: string | null): void {
  Sentry.setUser(accountId ? { id: accountId } : null);
}

export function captureCrashException(error: unknown, context: string): void {
  Sentry.captureException(error, { tags: { context } });
}

export { Sentry };
