import { AppState, type AppStateStatus } from "react-native";
import * as Updates from "expo-updates";
import { trackEvent } from "@/lib/analytics";
import logError from "@/lib/utils/logError";

/** Don't ask the update server more than this often while the app is open. */
const CHECK_INTERVAL_MS = 30 * 60 * 1000;

let started = false;
let checking = false;
let lastCheck = 0;

/**
 * Over-the-air JS updates (expo-updates, published with `eas update`).
 *
 * expo-updates already checks once at each cold start. This adds a check
 * when the app comes back to the foreground, since people keep it open in
 * the background for days. A downloaded update is applied on the next cold
 * start, never mid-session: reloading could drop an active workout or a
 * meal being logged.
 *
 * No-op in development and Expo Go, where updates are disabled.
 */
export function startUpdates(): () => void {
  if (started || !Updates.isEnabled || __DEV__) return noop;
  started = true;
  // The launch check already ran (or is running); start the clock from now.
  lastCheck = Date.now();

  const appState = AppState.addEventListener("change", (next: AppStateStatus) => {
    if (next === "active") void checkForUpdate();
  });

  return () => {
    started = false;
    appState.remove();
  };
}

async function checkForUpdate(): Promise<void> {
  if (checking || Date.now() - lastCheck < CHECK_INTERVAL_MS) return;
  checking = true;
  lastCheck = Date.now();
  try {
    const result = await Updates.checkForUpdateAsync();
    if (result.isAvailable) {
      await Updates.fetchUpdateAsync();
      trackEvent("ota_update_fetched", {});
    }
  } catch (error) {
    // Offline or the update server is down: try again next foreground.
    logError("ota_update_check", error);
  } finally {
    checking = false;
  }
}

const noop = () => undefined;
