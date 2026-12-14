import { useEffect, useRef } from "react";
import * as Notifications from "expo-notifications";
import { useRouter, type Href } from "expo-router";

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
      if (typeof url === "string" && url !== "/app") router.push(url as Href);
    };

    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => {
      sub.remove();
    };
  }, [isReady, router]);
}
