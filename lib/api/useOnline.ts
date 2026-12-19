import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { getHealth } from "./client";
import { isOnline, subscribeToOnline } from "./onlineStatus";

const RETRY_MS = 20_000;

/** Asks the server if it is there; `request` reports the answer to `onlineStatus`. */
const ping = () => {
  getHealth().catch(() => undefined);
};

/** Whether the server can be reached. Checks by itself while it can't, and on return to the app. */
export default function useOnline(): boolean {
  const online = useSyncExternalStore(subscribeToOnline, isOnline);

  useEffect(() => {
    ping();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") ping();
    });
    return () => {
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (online) return;
    const timer = setInterval(() => {
      if (AppState.currentState === "active") ping();
    }, RETRY_MS);
    return () => {
      clearInterval(timer);
    };
  }, [online]);

  return online;
}
