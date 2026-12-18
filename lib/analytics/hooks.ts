import { useEffect, useState } from "react";
import { storage } from "@/lib/storage/mmkv";
import { getPostHogClient } from "./client";
import { readAnalyticsOptOut } from "./mmkvStorage";

/**
 * Safely reads a PostHog boolean feature flag. Returns `defaultValue` when
 * PostHog is unconfigured, opted out, or still loading.
 */
export function useFeatureFlag(key: string, defaultValue = false): boolean {
  const [value, setValue] = useState<boolean>(() => {
    if (readAnalyticsOptOut(storage)) return defaultValue;
    return getPostHogClient()?.isFeatureEnabled(key) ?? defaultValue;
  });

  useEffect(() => {
    if (readAnalyticsOptOut(storage)) {
      setValue(defaultValue);
      return;
    }
    const client = getPostHogClient();
    if (!client) {
      setValue(defaultValue);
      return;
    }
    setValue(client.isFeatureEnabled(key));
    return client.onFeatureFlags(() => {
      setValue(client.isFeatureEnabled(key));
    });
  }, [key, defaultValue]);

  return value;
}

/**
 * Safely reads a PostHog multivariate flag value (`string | boolean | undefined`).
 */
export function useFeatureFlagValue(key: string): string | boolean | undefined {
  const [value, setValue] = useState<string | boolean | undefined>(() => {
    if (readAnalyticsOptOut(storage)) return undefined;
    return getPostHogClient()?.getFeatureFlag(key);
  });

  useEffect(() => {
    if (readAnalyticsOptOut(storage)) {
      setValue(undefined);
      return;
    }
    const client = getPostHogClient();
    if (!client) {
      setValue(undefined);
      return;
    }
    setValue(client.getFeatureFlag(key));
    return client.onFeatureFlags(() => {
      setValue(client.getFeatureFlag(key));
    });
  }, [key]);

  return value;
}
