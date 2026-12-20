"use no memo"; // The widget library runs these as plain functions, so the React Compiler must leave them alone.

import type { JSX } from "react";
import { AppState, Platform } from "react-native";
import type { WidgetTaskHandler } from "react-native-android-widget";
import { copyMeal } from "@/lib/db/repositories/foodShortcutsRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { getQuickWaterMl, hydrationLogKey, logHydration } from "@/lib/nutrition/hydration";
import { storage } from "@/lib/storage/mmkv";
import logError from "@/lib/utils/logError";
import CaloriesLeftWidget from "./CaloriesLeftWidget";
import { ADD_WATER, LOG_USUAL, widgetColors, type WidgetColors } from "./parts";
import { readWidgetSnapshot, type WidgetSnapshot } from "./snapshot";
import UsualMealWidget from "./UsualMealWidget";
import WaterWidget from "./WaterWidget";

/**
 * Android home-screen widgets: calories left, water and the usual meal.
 *
 * The launcher asks for a redraw through the headless task below (when a
 * widget is added, resized, tapped, or every 30 minutes). The app also
 * redraws them whenever what they show changes and when it goes to the
 * background, so they are current the moment the user leaves the app.
 */

type Draw = (snapshot: WidgetSnapshot, c: WidgetColors, width: number) => JSX.Element;

/** By the names in app.config.ts. */
const WIDGETS: Record<string, Draw> = {
  CaloriesLeft: (snapshot, c, width) => <CaloriesLeftWidget snapshot={snapshot} c={c} width={width} />,
  Water: (snapshot, c) => <WaterWidget snapshot={snapshot} c={c} />,
  UsualMeal: (snapshot, c) => <UsualMealWidget snapshot={snapshot} c={c} />,
};

const WATCHED_KEYS = new Set(["meals", "profile", "day_targets"]);
const DEBOUNCE_MS = 1000;

/** Light and dark versions; the launcher picks by the phone's theme. */
const render = (draw: Draw, snapshot: WidgetSnapshot, width: number) => ({
  light: draw(snapshot, widgetColors("light"), width),
  dark: draw(snapshot, widgetColors("dark"), width),
});

/** Does what a button on a widget says, without opening the app. */
function answerTap(action: string | undefined): void {
  if (action === ADD_WATER) {
    logHydration(getQuickWaterMl(getProfile().data?.measurementSystem ?? "metric"));
  } else if (action === LOG_USUAL) {
    // Read again: a second tap finds the meal already logged and adds nothing.
    const { slot, usual, logged } = readWidgetSnapshot().usual;
    if (usual && !logged) copyMeal(usual.mealId, slot);
  }
}

/** Registered in index.ts; runs without the app UI. */
export const widgetTaskHandler: WidgetTaskHandler = async ({ widgetInfo, widgetAction, clickAction, renderWidget }) => {
  if (!(widgetInfo.widgetName in WIDGETS) || widgetAction === "WIDGET_DELETED") return;
  if (widgetAction === "WIDGET_CLICK") {
    try {
      answerTap(clickAction);
    } catch (error) {
      logError("Widget tap error", error);
    }
  }
  renderWidget(render(WIDGETS[widgetInfo.widgetName], readWidgetSnapshot(), widgetInfo.width));
  // A glass or a meal shows on the other widgets too.
  if (widgetAction === "WIDGET_CLICK") await updateWidgets();
};

/** Redraws every widget. Safe without the app UI. */
export async function updateWidgets(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requestWidgetUpdate } = require("react-native-android-widget") as typeof import("react-native-android-widget");
    const snapshot = readWidgetSnapshot();
    await Promise.all(
      Object.entries(WIDGETS).map(([widgetName, draw]) =>
        requestWidgetUpdate({ widgetName, renderWidget: (info) => render(draw, snapshot, info.width) }),
      ),
    );
  } catch (error) {
    logError("updateWidgets", error);
  }
}

export function startWidgets(): () => void {
  if (Platform.OS !== "android") return () => undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const keys = storage.addOnValueChangedListener((key) => {
    if (!WATCHED_KEYS.has(key) && key !== hydrationLogKey()) return;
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
