import { useEffect } from "react";
import * as Notifications from "expo-notifications";
import { useRouter, type Href } from "expo-router";
import typeInstead from "@/lib/capture/typeInstead";
import { copyMeal } from "@/lib/db/repositories/foodShortcutsRepository";
import { currentSlot, showMealLogged } from "@/lib/meal/mealLogged";
import { MEAL_TYPE_OPTIONS } from "@/lib/meal/mealTypes";
import goHome from "@/lib/ui/goHome";
import logError from "@/lib/utils/logError";
import { LOG_USUAL_ACTION, OTHER_MEAL_ACTION } from "./actions";
import type { NotificationRoute } from "./planner";

const ROUTE_RECORD: Record<Exclude<NotificationRoute, "/app">, Href> = {
  "/app/(add)/manual-meal": "/app/(add)/manual-meal",
  "/app/(tabs)/diet": "/app/(tabs)/diet",
  "/app/(tabs)/workout": "/app/(tabs)/workout",
  "/app/(settings)/tape": "/app/(settings)/tape",
  "/app/(mealPlan)/prep": "/app/(mealPlan)/prep",
  "/app/(home)/weekly-report": "/app/(home)/weekly-report",
  "/app/(settings)/pro": "/app/(settings)/pro",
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

/** The tap last answered. Outside the hook: a remount must not answer it again and log a meal twice. */
let handled: string | null = null;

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
      // A cold start can deliver one tap both ways. The date: a daily reminder keeps its identifier.
      const tap = `${identifier}@${response.notification.date}`;
      if (handled === tap) return;
      handled = tap;
      Notifications.clearLastNotificationResponse();
      const { url, mealId, slot } = content.data;
      if (response.actionIdentifier === OTHER_MEAL_ACTION) {
        typeInstead(router);
        return;
      }
      if (response.actionIdentifier === LOG_USUAL_ACTION && typeof mealId === "string") {
        // On Today, so the new total is there to see.
        goHome(router);
        if (logUsual(mealId, slot)) return;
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
