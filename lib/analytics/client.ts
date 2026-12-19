import * as Application from "expo-application";
import PostHog from "posthog-react-native";
import { useCallback } from "react";
import { Platform } from "react-native";
import { useMMKVString } from "react-native-mmkv";
import type { AnalyticsEventMap, AnalyticsEventName, EntitlementSummary } from "@/shared/analytics";
import type { Profile } from "@/shared/domain";
import { storage } from "@/lib/storage/mmkv";
import { getPostHogConfig } from "./config";
import { createAnalyticsTracker, type PostHogClientLike } from "./logic";
import {
  ANALYTICS_OPT_OUT_KEY,
  clearFirstFoodLogRecorded,
  createPostHogMmkvStorage,
  isOptedOutValue,
  readAnalyticsOptOut,
  writeAnalyticsOptOut,
} from "./mmkvStorage";
import { captureSentryException, initAppSentry, isAppSentryEnabled, setSentryUser } from "./sentry";

let clientInstance: PostHog | null | undefined;

function toClientLike(client: PostHog | null): PostHogClientLike | null {
  if (!client) return null;
  return client as unknown as PostHogClientLike;
}

/**
 * Lazily initializes the singleton `PostHog` client when `EXPO_PUBLIC_POSTHOG_API_KEY`
 * is set (and never during E2E builds). Not before someone has turned usage
 * statistics on: nothing is loaded or sent until then.
 */
export function getPostHogClient(): PostHog | null {
  if (clientInstance !== undefined) return clientInstance;
  if (readAnalyticsOptOut(storage)) return null;
  const config = getPostHogConfig();
  if (!config) {
    clientInstance = null;
    return null;
  }

  try {
    const client = new PostHog(config.apiKey, {
      host: config.host,
      customStorage: createPostHogMmkvStorage(storage),
      captureAppLifecycleEvents: true,
      errorTracking: {
        autocapture: {
          uncaughtExceptions: !isAppSentryEnabled(),
          unhandledRejections: !isAppSentryEnabled(),
        },
      },
    });
    clientInstance = client;
    return client;
  } catch {
    clientInstance = null;
    return null;
  }
}

const tracker = createAnalyticsTracker({
  getClient: () => toClientLike(getPostHogClient()),
  store: storage,
});

export function trackEvent<E extends AnalyticsEventName>(
  event: E,
  properties?: AnalyticsEventMap[E],
): void {
  tracker.track(event, properties);
}

export function trackScreen(
  pathname: string,
  params?: Record<string, string | string[] | undefined>,
): void {
  tracker.trackScreen(pathname, params);
}

export function trackMealLogged(
  props: Omit<AnalyticsEventMap["meal_logged"], "is_first_meal">,
): void {
  tracker.trackMealLogged(props);
}

export function identifyAnalyticsUser(
  userId: string,
  profile?: Profile,
  entitlement?: EntitlementSummary,
  region?: string,
): void {
  tracker.identifyUser(userId, profile, entitlement, {
    platform: Platform.OS,
    appVersion: Application.nativeApplicationVersion,
    region,
  });
}

export function syncAnonymousAnalyticsProperties(
  profile?: Profile,
  entitlement?: EntitlementSummary,
): void {
  tracker.syncAnonymousProperties({
    profile,
    entitlement,
    platform: Platform.OS,
    appVersion: Application.nativeApplicationVersion,
  });
}

export function resetAnalyticsUser(options?: { clearMilestones?: boolean }): void {
  if (options?.clearMilestones) {
    clearFirstFoodLogRecorded(storage);
  }
  tracker.resetUser();
}

export function captureAnalyticsException(
  error: unknown,
  properties?: Record<string, unknown>,
): void {
  if (readAnalyticsOptOut(storage)) return;
  if (isAppSentryEnabled()) {
    captureSentryException(error, properties);
    return;
  }
  tracker.captureException(error, properties);
}

export function getAnalyticsCorrelationHeaders(): Record<string, string> {
  return tracker.getRequestCorrelationHeaders();
}

export function isAnalyticsOptedOut(): boolean {
  return readAnalyticsOptOut(storage);
}

export async function setAnalyticsOptOut(optedOut: boolean): Promise<void> {
  if (optedOut) {
    const client = getPostHogClient();
    trackEvent("analytics_opt_out_changed", { opted_out: true });
    await client?.flush().catch(() => undefined);
    writeAnalyticsOptOut(storage, true);
    setSentryUser(null);
    tracker.clearCachedIdentity();
    await client?.optOut();
  } else {
    writeAnalyticsOptOut(storage, false);
    // First, so PostHog leaves crash reports to it.
    initAppSentry();
    await getPostHogClient()?.optIn();
    trackEvent("analytics_opt_out_changed", { opted_out: false });
  }
}

export function useAnalyticsOptOut(): [boolean, (optedOut: boolean) => void] {
  const [raw] = useMMKVString(ANALYTICS_OPT_OUT_KEY, storage);
  const optedOut = isOptedOutValue(raw);
  const update = useCallback((next: boolean) => {
    void setAnalyticsOptOut(next);
  }, []);
  return [optedOut, update];
}

export function isAnalyticsFeatureEnabled(key: string, defaultValue = false): boolean {
  if (readAnalyticsOptOut(storage)) return defaultValue;
  const client = getPostHogClient();
  if (!client) return defaultValue;
  return client.isFeatureEnabled(key);
}

export function getAnalyticsFeatureFlag(key: string): string | boolean | undefined {
  if (readAnalyticsOptOut(storage)) return undefined;
  const client = getPostHogClient();
  if (!client) return undefined;
  return client.getFeatureFlag(key);
}
