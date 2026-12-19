import type { MiddlewareHandler } from "hono";
import { PostHog, posthogHonoMiddleware } from "posthog-node";
import {
  sanitizeEventProperties,
  type AnalyticsEventMap,
  type AnalyticsEventName,
} from "../../../shared/analytics";

export type PostHogNodeClientLike = {
  capture: (message: {
    distinctId: string;
    event: string;
    properties?: Record<string, unknown>;
  }) => void;
  identify: (message: {
    distinctId: string;
    properties?: Record<string, unknown>;
  }) => void;
  captureException: (
    error: unknown,
    options?: {
      distinctId?: string;
      properties?: Record<string, unknown>;
    },
  ) => void;
  isFeatureEnabled?: (
    key: string,
    distinctId: string,
  ) => Promise<boolean | undefined>;
  getFeatureFlag?: (
    key: string,
    distinctId: string,
  ) => Promise<string | boolean | undefined>;
  flush?: () => Promise<void>;
  shutdown?: () => Promise<void>;
};

export type ServerAnalytics = {
  readonly enabled: boolean;
  readonly middleware: MiddlewareHandler;
  capture: <E extends AnalyticsEventName>(
    distinctId: string,
    event: E,
    properties?: AnalyticsEventMap[E],
  ) => void;
  identify: (distinctId: string, properties: Record<string, unknown>) => void;
  captureException: (
    error: unknown,
    distinctId?: string,
    properties?: Record<string, unknown>,
  ) => void;
  isFeatureEnabled: (
    key: string,
    distinctId: string,
    defaultValue?: boolean,
  ) => Promise<boolean>;
  getFeatureFlag: (
    key: string,
    distinctId: string,
  ) => Promise<string | boolean | undefined>;
  flush: () => Promise<void>;
  shutdown: () => Promise<void>;
};

export type CreateServerAnalyticsOptions = {
  apiKey?: string;
  host?: string;
  disabled?: boolean;
  client?: PostHogNodeClientLike;
  /**
   * Whether the person behind the current request shares how they use the app.
   * Without a yes, events are counted but linked to nobody.
   */
  hasConsent?: () => boolean;
};

/** Everyone who doesn't share their usage, counted together. */
const ANONYMOUS_ID = "server";

const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";

const noopMiddleware: MiddlewareHandler = async (_c, next) => {
  await next();
};

export function createServerAnalytics(
  options: CreateServerAnalyticsOptions = {},
): ServerAnalytics {
  if (options.disabled) {
    return createNoopAnalytics();
  }

  let rawPostHog: PostHog | null = null;
  let client: PostHogNodeClientLike | null = options.client ?? null;

  const trimmedKey = options.apiKey?.trim();
  if (!client && trimmedKey) {
    if (/^https?:\/\//i.test(trimmedKey)) {
      console.warn("[analytics] POSTHOG_API_KEY looks like a URL instead of a phc_... project key; PostHog disabled.");
    } else {
      rawPostHog = new PostHog(trimmedKey, {
        host: options.host?.trim() || DEFAULT_POSTHOG_HOST,
      });
      client = rawPostHog;
    }
  }

  if (!client) {
    return createNoopAnalytics();
  }

  const hasConsent = options.hasConsent ?? (() => false);
  const idFor = (distinctId: string) => (hasConsent() ? distinctId : ANONYMOUS_ID);

  const posthogMiddleware = rawPostHog ? posthogHonoMiddleware(rawPostHog) : noopMiddleware;
  const middleware: MiddlewareHandler = (c, next) =>
    hasConsent() ? posthogMiddleware(c, next) : noopMiddleware(c, next);

  return {
    enabled: true,
    middleware,
    capture(distinctId, event, properties) {
      if (!distinctId) return;
      try {
        client.capture({
          distinctId: idFor(distinctId),
          event,
          properties: sanitizeEventProperties(properties),
        });
      } catch {
        // Analytics must never break API request handling.
      }
    },
    identify(distinctId, properties) {
      if (!distinctId || !hasConsent()) return;
      try {
        const cleaned = sanitizeEventProperties(properties);
        if (Object.keys(cleaned).length === 0) return;
        client.identify({
          distinctId,
          properties: cleaned,
        });
      } catch {
        // Non-fatal.
      }
    },
    captureException(error, distinctId, properties) {
      try {
        client.captureException(error, {
          distinctId: idFor(distinctId || ANONYMOUS_ID),
          properties: sanitizeEventProperties(properties),
        });
      } catch {
        // Non-fatal.
      }
    },
    async isFeatureEnabled(key, distinctId, defaultValue = false) {
      if (!client.isFeatureEnabled) return defaultValue;
      try {
        const enabled = await client.isFeatureEnabled(key, distinctId);
        return enabled ?? defaultValue;
      } catch {
        return defaultValue;
      }
    },
    async getFeatureFlag(key, distinctId) {
      if (!client.getFeatureFlag) return undefined;
      try {
        return await client.getFeatureFlag(key, distinctId);
      } catch {
        return undefined;
      }
    },
    async flush() {
      await client.flush?.().catch(() => undefined);
    },
    async shutdown() {
      await client.shutdown?.().catch(() => undefined);
    },
  };
}

function createNoopAnalytics(): ServerAnalytics {
  return {
    enabled: false,
    middleware: noopMiddleware,
    capture: () => undefined,
    identify: () => undefined,
    captureException: () => undefined,
    isFeatureEnabled: (_key, _distinctId, defaultValue = false) =>
      Promise.resolve(defaultValue),
    getFeatureFlag: () => Promise.resolve(undefined),
    flush: () => Promise.resolve(),
    shutdown: () => Promise.resolve(),
  };
}
