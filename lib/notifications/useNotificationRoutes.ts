import { useEffect } from "react";
import { AppState } from "react-native";
import * as Notifications from "expo-notifications";
import { useRouter, type Href } from "expo-router";
import typeInstead from "@/lib/capture/typeInstead";
import { copyMeal } from "@/lib/db/repositories/foodShortcutsRepository";
import { currentSlot, showMealLogged } from "@/lib/meal/mealLogged";
import { MEAL_TYPE_OPTIONS } from "@/lib/meal/mealTypes";
import goHome from "@/lib/ui/goHome";
import logError from "@/lib/utils/logError";
import { LOG_USUAL_ACTION, OTHER_MEAL_ACTION } from "./actions";
import { claimTap } from "./answeredTaps";
import { answerMealTap } from "./backgroundLog";
import type { NotificationRoute } from "./planner";
import { readMealTap, tapKey } from "./usualTap";

const ROUTE_RECORD: Record<Exclude<NotificationRoute, "/app">, Href> = {
  "/app/(add)/manual-meal": "/app/(add)/manual-meal",
  "/app/(tabs)/diet": "/app/(tabs)/diet",
  "/app/(tabs)/workout": "/app/(tabs)/workout",
  "/app/(settings)/tape": "/app/(settings)/tape",
  "/app/(mealPlan)/prep": "/app/(mealPlan)/prep",
  "/app/(home)/weekly-report": "/app/(home)/weekly-report",
  "/app/(settings)/pro": "/app/(settings)/pro",
  "/app/(share)/intake": "/app/(share)/intake",
};

const NOTIFICATION_ROUTES = new Map<string, Href>(Object.entries(ROUTE_RECORD));

/** "Log it": the same meal again, with Undo. False when the copied meal is gone. */
function logUsual(mealId: string, slot: unknown): boolean {
  const mealSlot = MEAL_TYPE_OPTIONS.find((option) => option.value === slot)?.value ?? currentSlot();
  try {
    showMealLogged(copyMeal(mealId, mealSlot), mealSlot);
    return true;
  } catch (error) {
    logError("Log usual meal error", error);
    return false;
  }
}

/**
 * Opens the screen a tapped notification points at (`data.url`), including
 * the tap that cold-started the app, and does what its buttons say. Waits until the app stack is mounted.
 */
export default function useNotificationRoutes(isReady: boolean): void {
  const router = useRouter();

  useEffect(() => {
    if (!isReady) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const { identifier, content } = response.notification.request;
      Notifications.clearLastNotificationResponse();
      // "Undo", or "Log it" with Ripe in the background: no screen to show, the notification answers.
      const mealTap = readMealTap(response);
      if (mealTap && (mealTap.action !== LOG_USUAL_ACTION || AppState.currentState !== "active")) {
        answerMealTap(mealTap).catch((error: unknown) => {
          logError("Answer notification error", error);
        });
        return;
      }
      // A cold start can deliver one tap both ways, and the background task may have answered it.
      if (!claimTap(tapKey(identifier, response.notification.date))) return;
      const { url, mealId, slot, shareUrl } = content.data;
      if (response.actionIdentifier === OTHER_MEAL_ACTION) {
        typeInstead(router);
        return;
      }
      if (response.actionIdentifier === LOG_USUAL_ACTION && typeof mealId === "string") {
        // On Today, so the new total is there to see.
        goHome(router);
        if (logUsual(mealId, slot)) {
          // This button no longer closes the notification by opening the app.
          void Notifications.dismissNotificationAsync(identifier);
          return;
        }
      }
      if (url === "/app/(share)/intake" && typeof shareUrl === "string" && shareUrl.trim()) {
        router.push({ pathname: "/app/(share)/intake", params: { url: shareUrl } });
        return;
      }
      const target = typeof url === "string" ? NOTIFICATION_ROUTES.get(url) : undefined;
      if (target) router.push(target);
    };

    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => {
      sub.remove();
    };
  }, [isReady, router]);
}
