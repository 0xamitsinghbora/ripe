import { useEffect, useState } from "react";
import { scanMenu } from "@/lib/api/client";
import { isOfflineError } from "@/lib/api/errors";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import logError from "@/lib/utils/logError";
import type { MenuScanContext, MenuScanResponse } from "@/shared/api";

export type MenuScan =
  | { status: "reading" }
  | { status: "ready"; result: MenuScanResponse }
  /** `offline`: the server wasn't reached, so the photo isn't to blame. */
  | { status: "failed"; offline: boolean }
  /** Ripe Pro only. */
  | { status: "pro" };

/** Reads a menu photo once. `retry` reads it again after a failure. */
export default function useMenuScan(photoUri: string | undefined, context: MenuScanContext): { scan: MenuScan; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [scan, setScan] = useState<MenuScan>(photoUri ? { status: "reading" } : { status: "failed", offline: false });
  // What was left when the photo was taken: logging a dish doesn't read the menu again.
  const [asked] = useState(context);

  useEffect(() => {
    if (!photoUri) return;
    let active = true;
    const retryAfterSignIn = () => {
      if (active) setAttempt((n) => n + 1);
    };
    scanMenu(photoUri, asked)
      .then((result) => {
        if (active) setScan({ status: "ready", result });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (getPaywallGateReason(error)) {
          setScan({ status: "pro" });
          return;
        }
        const offline = isOfflineError(error);
        setScan({ status: "failed", offline });
        if (offline) return;
        if (!handleAuthRequiredError(error, "Sign in to read menus.", retryAfterSignIn)) logError("Menu scan failed", error);
      });
    return () => {
      active = false;
    };
  }, [photoUri, asked, attempt]);

  const retry = () => {
    setScan({ status: "reading" });
    setAttempt((n) => n + 1);
  };
  return { scan, retry };
}
