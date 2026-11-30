import { AppState, Platform } from "react-native";
import type { WidgetTaskHandler } from "react-native-android-widget";
import { storage } from "@/lib/storage/mmkv";
import { reportError } from "@/lib/analytics";
import { renderCaloriesLeft } from "./CaloriesLeftWidget";
import { readWidgetSnapshot } from "./snapshot";

/**
 * Android home-screen widget: calories left today plus quick-log buttons.
 *
 * The launcher asks for a redraw through the headless task below (when the
 * widget is added, resized, or every 30 minutes). The app also redraws it
 * whenever meals or targets change and when it goes to the background, so
 * the number is current the moment the user leaves the app.
 */

export const WIDGET_NAME = "CaloriesLeft";
const WATCHED_KEYS = new Set(["meals", "profile"]);
const DEBOUNCE_MS = 1000;

/** Registered in index.ts; runs without the app UI. */
export const widgetTaskHandler: WidgetTaskHandler = async ({ widgetInfo, widgetAction, renderWidget }) => {
  if (widgetInfo.widgetName !== WIDGET_NAME) return;
  if (widgetAction === "WIDGET_DELETED" || widgetAction === "WIDGET_CLICK") return;
  renderWidget(renderCaloriesLeft(readWidgetSnapshot(), widgetInfo.width));
  await Promise.resolve();
};

export async function updateWidgets(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requestWidgetUpdate } = require("react-native-android-widget") as typeof import("react-native-android-widget");
    const snapshot = readWidgetSnapshot();
    await requestWidgetUpdate({
      widgetName: WIDGET_NAME,
      renderWidget: (info) => renderCaloriesLeft(snapshot, info.width),
    });
  } catch (error) {
    reportError(error, "updateWidgets");
  }
}

export function startWidgets(): () => void {
  if (Platform.OS !== "android") return () => undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const keys = storage.addOnValueChangedListener((key) => {
    if (!WATCHED_KEYS.has(key)) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void updateWidgets(), DEBOUNCE_MS);
  });
  const appState = AppState.addEventListener("change", (state) => {
    // A new day resets the count even if nothing was logged.
    if (state === "background" || state === "active") void updateWidgets();
  });
  return () => {
    if (timer) clearTimeout(timer);
    keys.remove();
    appState.remove();
  };
}
