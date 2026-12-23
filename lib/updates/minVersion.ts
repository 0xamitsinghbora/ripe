import { useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import * as Application from "expo-application";
import Constants from "expo-constants";
import * as api from "@/lib/api/client";
import { storage } from "@/lib/storage/mmkv";
import { HOUR_MS } from "@/shared/math";

const PLAY_STORE_URL_BASE = "https://play.google.com/store/apps/details?id=";
const APP_STORE_URL_BASE = "https://apps.apple.com/app/id";

/**
 * Forced update. The server's /health reports the oldest app version still
 * allowed to run (MIN_APP_VERSION); an older native build shows a blocking
 * "please update" screen (components/errors/UpdateRequiredGate.tsx).
 *
 * The native version is compared, not the JS bundle's: an OTA update can't
 * fix a native build that's too old. The last answer is kept, so a build
 * known to be too old stays blocked while offline.
 */

const STORAGE_KEY = "min_app_version";
const CHECK_INTERVAL_MS = 6 * HOUR_MS;

const listeners = new Set<() => void>();
let lastCheck = 0;

/** The running native version ("1.2.1"); the config's version in Expo Go and on web. */
function currentAppVersion(): string {
  return Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? "0.0.0";
}

/** -1, 0 or 1, comparing dotted numeric versions ("1.10.0" > "1.9.3"). Non-numbers count as 0. */
function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

function isUpdateRequired(current: string, minimum: string | null | undefined): boolean {
  return !!minimum && compareVersions(current, minimum) < 0;
}

function storedMinimum(): string | null {
  return storage.getString(STORAGE_KEY) ?? null;
}

function setMinimum(minimum: string | null): void {
  if (minimum === storedMinimum()) return;
  if (minimum) storage.set(STORAGE_KEY, minimum);
  else storage.delete(STORAGE_KEY);
  for (const listener of listeners) listener();
}

async function check(): Promise<void> {
  if (Date.now() - lastCheck < CHECK_INTERVAL_MS) return;
  lastCheck = Date.now();
  try {
    const { minAppVersion } = await api.getHealth();
    setMinimum(minAppVersion);
  } catch {
    // Offline or the server is asleep: keep the last answer, try again later.
    lastCheck = 0;
  }
}

/** Checks at launch and whenever the app returns to the foreground (at most every 6 hours). */
export function startMinVersionCheck(): () => void {
  void check();
  const sub = AppState.addEventListener("change", (state) => {
    if (state === "active") void check();
  });
  return () => { sub.remove(); };
}

/** True while this build is older than the server's minimum. */
export function useUpdateRequired(): boolean {
  const minimum = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    storedMinimum
  );
  return isUpdateRequired(currentAppVersion(), minimum);
}

/** The store page to update from. */
export function storeUrl(): string | null {
  if (Platform.OS === "android") {
    const id = Application.applicationId ?? "";
    return id ? `${PLAY_STORE_URL_BASE}${id}` : null;
  }
  const extra: Record<string, unknown> | undefined = Constants.expoConfig?.extra;
  const appStoreId = extra?.appStoreId;
  return typeof appStoreId === "string" && appStoreId ? `${APP_STORE_URL_BASE}${appStoreId}` : null;
}
