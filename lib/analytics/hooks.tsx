import { useEffect } from "react";
import { useSegments } from "expo-router";
import { posthog } from "./client";

/**
 * Sends a `$screen` event for every route change. Uses the route template
 * (`/app/(workout)/exercise/[id]`) rather than the URL, so ids and params
 * never reach PostHog and screens group together in insights.
 */
export function ScreenTracker() {
  const segments = useSegments();
  const screen = `/${segments.join("/")}`;

  useEffect(() => {
    void posthog.screen(screen);
  }, [screen]);

  return null;
}

/**
 * Stops session replay while the calling screen is mounted, for live camera
 * feeds and scanners that can show the user's surroundings. The rest of the
 * session keeps recording when the screen closes (or `active` turns false,
 * for modals that stay mounted).
 */
export function usePauseSessionReplay(active = true) {
  useEffect(() => {
    if (!active) return;
    void posthog.stopSessionRecording();
    return () => {
      void posthog.startSessionRecording(true);
    };
  }, [active]);
}
