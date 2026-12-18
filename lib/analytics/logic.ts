import {
  buildPersonProperties,
  normalizeScreenName,
  sanitizeEventProperties,
  sanitizeScreenParams,
  type AnalyticsEventMap,
  type AnalyticsEventName,
  type EntitlementSummary,
} from "@/shared/analytics";
import type { Profile } from "@/shared/domain";
import type { StorageLike } from "@/lib/storage/migrations";
import {
  hasRecordedFirstFoodLog,
  markFirstFoodLogRecorded,
  readAnalyticsOptOut,
} from "./mmkvStorage";

export type PostHogClientLike = {
  capture: (event: string, properties?: Record<string, unknown>) => void;
  screen: (name: string, properties?: Record<string, unknown>) => void;
  identify: (distinctId: string, properties?: Record<string, unknown>) => void;
  reset: () => void;
  captureException: (error: unknown, properties?: Record<string, unknown>) => void;
  optOut: () => Promise<void> | void;
  optIn: () => Promise<void> | void;
  getDistinctId: () => string | undefined;
  getSessionId: () => string | undefined;
  isFeatureEnabled: (key: string) => boolean | undefined;
  getFeatureFlag: (key: string) => string | boolean | undefined;
};

/**
 * Pure dispatcher wrapping any `PostHogClientLike` + `StorageLike` so client
 * analytics logic (opt-out gating, PII sanitization, first-food milestone,
 * identity deduplication) can be unit-tested in Node without RN runtime.
 */
export function createAnalyticsTracker(params: {
  getClient: () => PostHogClientLike | null;
  store: StorageLike;
}) {
  let lastIdentifiedUserId: string | null = null;
  let lastPersonPropsSignature: string | null = null;

  const isEnabled = (): boolean => {
    if (readAnalyticsOptOut(params.store)) return false;
    return params.getClient() !== null;
  };

  const track = <E extends AnalyticsEventName>(
    event: E,
    properties?: AnalyticsEventMap[E],
  ): void => {
    if (!isEnabled()) return;
    const client = params.getClient();
    if (!client) return;
    try {
      client.capture(
        event,
        sanitizeEventProperties(properties),
      );
    } catch {
      // Non-fatal.
    }
  };

  const trackScreen = (
    pathname: string,
    routeParams?: Record<string, string | string[] | undefined>,
  ): void => {
    if (!isEnabled()) return;
    const client = params.getClient();
    if (!client) return;
    try {
      const screenName = normalizeScreenName(pathname);
      const cleanedParams = sanitizeScreenParams(routeParams);
      client.screen(screenName, cleanedParams);
    } catch {
      // Non-fatal.
    }
  };

  const trackMealLogged = (
    props: Omit<AnalyticsEventMap["meal_logged"], "is_first_meal">,
  ): void => {
    const isFirstMeal = !hasRecordedFirstFoodLog(params.store);
    if (isFirstMeal) {
      markFirstFoodLogRecorded(params.store);
    }
    track("meal_logged", { ...props, is_first_meal: isFirstMeal });
    if (isFirstMeal) {
      track("first_food_log", {
        method: props.method,
        meal_type: props.meal_type,
        calories: props.calories,
        protein_g: props.protein_g,
      });
    }
  };

  const identifyUser = (
    userId: string,
    profile?: Profile,
    entitlement?: EntitlementSummary,
    extra?: { platform?: string; appVersion?: string | null; region?: string },
  ): void => {
    if (!userId || !isEnabled()) return;
    const client = params.getClient();
    if (!client) return;

    const personProps = buildPersonProperties({
      profile,
      entitlement,
      platform: extra?.platform,
      appVersion: extra?.appVersion,
      region: extra?.region,
    });
    const signature = JSON.stringify(personProps);
    if (lastIdentifiedUserId === userId && lastPersonPropsSignature === signature) {
      return;
    }

    try {
      client.identify(userId, { $set: personProps });
      lastIdentifiedUserId = userId;
      lastPersonPropsSignature = signature;
    } catch {
      // Non-fatal.
    }
  };

  const syncAnonymousProperties = (paramsInput: {
    profile?: Profile;
    entitlement?: EntitlementSummary;
    platform?: string;
    appVersion?: string | null;
    region?: string;
  }): void => {
    if (!isEnabled()) return;
    const client = params.getClient();
    if (!client) return;
    const distinctId = client.getDistinctId();
    if (!distinctId) return;

    const personProps = buildPersonProperties(paramsInput);
    const signature = JSON.stringify(personProps);
    if (lastIdentifiedUserId === distinctId && lastPersonPropsSignature === signature) {
      return;
    }
    try {
      client.capture("$set", { $set: personProps });
      lastIdentifiedUserId = distinctId;
      lastPersonPropsSignature = signature;
    } catch {
      // Non-fatal.
    }
  };

  const resetUser = (): void => {
    lastIdentifiedUserId = null;
    lastPersonPropsSignature = null;
    const client = params.getClient();
    if (!client) return;
    try {
      client.reset();
    } catch {
      // Non-fatal.
    }
  };

  const captureException = (
    error: unknown,
    properties?: Record<string, unknown>,
  ): void => {
    if (!isEnabled()) return;
    const client = params.getClient();
    if (!client) return;
    try {
      client.captureException(error, sanitizeEventProperties(properties));
    } catch {
      // Non-fatal.
    }
  };

  const getRequestCorrelationHeaders = (): Record<string, string> => {
    if (!isEnabled()) return {};
    const client = params.getClient();
    if (!client) return {};
    try {
      const headers: Record<string, string> = {};
      const distinctId = client.getDistinctId();
      const sessionId = client.getSessionId();
      if (distinctId) headers["X-PostHog-Distinct-Id"] = distinctId;
      if (sessionId) headers["X-PostHog-Session-Id"] = sessionId;
      return headers;
    } catch {
      return {};
    }
  };

  const clearCachedIdentity = (): void => {
    lastIdentifiedUserId = null;
    lastPersonPropsSignature = null;
  };

  return {
    isEnabled,
    track,
    trackScreen,
    trackMealLogged,
    identifyUser,
    syncAnonymousProperties,
    resetUser,
    captureException,
    getRequestCorrelationHeaders,
    clearCachedIdentity,
  };
}
