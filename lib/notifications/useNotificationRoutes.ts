import { useEffect, useRef } from "react";
import * as Notifications from "expo-notifications";
import { useRouter, type Href } from "expo-router";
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

/**
 * Opens the screen a tapped notification points at (`data.url`), including
 * the tap that cold-started the app. Waits until the app stack is mounted.
 */
export default function useNotificationRoutes(isReady: boolean): void {
  const router = useRouter();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!isReady) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const { identifier, content } = response.notification.request;
      // The cold-start response is returned again on every call: handle it once.
      if (handled.current === identifier) return;
      handled.current = identifier;
      const url = content.data.url;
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
