import type { StorageLike } from "@/lib/storage/migrations";

const POSTHOG_STORAGE_PREFIX = "posthog:";
export const ANALYTICS_OPT_OUT_KEY = "analytics.opt_out";
export const FIRST_FOOD_LOGGED_KEY = "analytics.first_food_logged";

export type PostHogStorageAdapter = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

/**
 * Synchronous MMKV-backed `PostHogCustomStorage` adapter.
 * Persists distinct ID, anonymous ID, queued events, and feature flags
 * locally without requiring `@react-native-async-storage/async-storage`.
 */
export function createPostHogMmkvStorage(store: StorageLike): PostHogStorageAdapter {
  return {
    getItem(key: string): string | null {
      try {
        return store.getString(`${POSTHOG_STORAGE_PREFIX}${key}`) ?? null;
      } catch {
        return null;
      }
    },
    setItem(key: string, value: string): void {
      try {
        store.set(`${POSTHOG_STORAGE_PREFIX}${key}`, value);
      } catch {
        // Ignore storage write errors so analytics never crashes the app.
      }
    },
  };
}

/** Off until someone turns it on: "0" is the only stored yes. */
export function isOptedOutValue(raw: string | undefined): boolean {
  return raw !== "0";
}

export function readAnalyticsOptOut(store: StorageLike): boolean {
  try {
    return isOptedOutValue(store.getString(ANALYTICS_OPT_OUT_KEY));
  } catch {
    return true;
  }
}

export function writeAnalyticsOptOut(store: StorageLike, optedOut: boolean): void {
  store.set(ANALYTICS_OPT_OUT_KEY, optedOut ? "1" : "0");
}

export function hasRecordedFirstFoodLog(store: StorageLike): boolean {
  try {
    return store.getString(FIRST_FOOD_LOGGED_KEY) === "1";
  } catch {
    return false;
  }
}

export function markFirstFoodLogRecorded(store: StorageLike): void {
  store.set(FIRST_FOOD_LOGGED_KEY, "1");
}

export function clearFirstFoodLogRecorded(store: StorageLike): void {
  store.delete(FIRST_FOOD_LOGGED_KEY);
}
