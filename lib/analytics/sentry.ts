import * as Sentry from "@sentry/react-native";
import * as Application from "expo-application";
import Constants from "expo-constants";
import type { ComponentType } from "react";
import { Platform } from "react-native";
import { isE2eBuild } from "@/lib/e2e/isE2eBuild";
import { storage } from "@/lib/storage/mmkv";
import { sanitizeEventProperties } from "@/shared/analytics";
import { readAnalyticsOptOut } from "./mmkvStorage";

let sentryInitialized = false;

export function getSentryDsn(): string | undefined {
  if (isE2eBuild()) return undefined;
  const extra = Constants.expoConfig?.extra as { sentry?: { dsn?: string } } | undefined;
  return extra?.sentry?.dsn?.trim() || undefined;
}

export function isAppSentryEnabled(): boolean {
  return sentryInitialized && !readAnalyticsOptOut(storage);
}

/**
 * Initializes Sentry once when `EXPO_PUBLIC_SENTRY_DSN` is configured.
 * Safe no-op in E2E builds, when no DSN is present, and until someone shares
 * how they use the app.
 */
export function initAppSentry(): boolean {
  if (sentryInitialized) return true;
  if (readAnalyticsOptOut(storage)) return false;
  const dsn = getSentryDsn();
  if (!dsn) return false;

  try {
    Sentry.init({
      dsn,
      enabled: true,
      environment: __DEV__ ? "development" : "production",
      tracesSampleRate: __DEV__ ? 0 : 0.1,
      sendDefaultPii: false,
      beforeSend(event) {
        if (readAnalyticsOptOut(storage)) return null;
        return event;
      },
      beforeSendTransaction(event) {
        return readAnalyticsOptOut(storage) ? null : event;
      },
    });
    Sentry.setTag("platform", Platform.OS);
    if (Application.nativeApplicationVersion) {
      Sentry.setTag("app_version", Application.nativeApplicationVersion);
    }
    sentryInitialized = true;
    return true;
  } catch {
    return false;
  }
}

export function setSentryUser(userId: string | null): void {
  if (!sentryInitialized) return;
  try {
    if (!userId || readAnalyticsOptOut(storage)) {
      Sentry.setUser(null);
      return;
    }
    Sentry.setUser({ id: userId });
  } catch {
    // Non-fatal.
  }
}

export function captureSentryException(
  error: unknown,
  properties?: Record<string, unknown>,
): void {
  if (!isAppSentryEnabled()) return;
  try {
    const cleaned = sanitizeEventProperties(properties);
    Sentry.withScope((scope) => {
      for (const [k, v] of Object.entries(cleaned)) {
        scope.setExtra(k, v);
      }
      Sentry.captureException(error);
    });
  } catch {
    // Non-fatal.
  }
}

export function wrapWithSentry<P extends Record<string, unknown>>(
  Component: ComponentType<P>,
): ComponentType<P> {
  return Sentry.wrap(Component);
}
