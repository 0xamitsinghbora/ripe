import { useGlobalSearchParams, usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { normalizeScreenName, sanitizeScreenParams } from "@/shared/analytics";
import { trackScreen } from "./client";

/**
 * Tracks Expo Router screen transitions via PostHog `$screen` events,
 * deduplicating identical consecutive route+param renders.
 */
export function useScreenTracking(): void {
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const lastSignatureRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname) return;
    const screenName = normalizeScreenName(pathname);
    const cleaned = sanitizeScreenParams(params);
    const signature = `${screenName}:${JSON.stringify(cleaned)}`;
    if (lastSignatureRef.current === signature) return;
    lastSignatureRef.current = signature;
    trackScreen(pathname, cleaned);
  }, [pathname, params]);
}
