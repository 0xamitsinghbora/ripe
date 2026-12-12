import Constants from "expo-constants";
import PostHog from "posthog-react-native";
import { crashReportingEnabled } from "../monitoring/sentry";

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;

const projectToken = extra.posthogKey ?? "";
const host = extra.posthogHost ?? "https://us.i.posthog.com";

/** False when no PostHog key was set at build time: nothing is sent. */
export const analyticsEnabled = projectToken.length > 0;

/**
 * The one PostHog client. It lives outside React so non-UI code (sync, meal
 * analysis, the session) can report events too; `PostHogProvider` reuses it.
 *
 * Privacy: replay masks all text inputs and images (meal photos included),
 * and recording pauses entirely while a camera is open (see
 * `usePauseSessionReplay`). Persons are only created once identified.
 */
export const posthog = new PostHog(analyticsEnabled ? projectToken : "phc_disabled", {
  host,
  disabled: !analyticsEnabled,
  personProfiles: "identified_only",
  captureAppLifecycleEvents: true,
  enableSessionReplay: true,
  sessionReplayConfig: {
    maskAllTextInputs: true,
    maskAllImages: true,
    maskAllSandboxedViews: true,
    // Console output can include server error bodies; keep it out of replays.
    captureLog: false,
    captureNetworkTelemetry: true,
    throttleDelayMs: 1000,
  },
  // Sentry owns crash reporting when it is configured (lib/monitoring); two
  // native crash handlers would fight over the same signals.
  errorTracking: {
    autocapture: {
      uncaughtExceptions: !crashReportingEnabled,
      unhandledRejections: !crashReportingEnabled,
      nativeCrashes: !crashReportingEnabled,
    },
  },
});
