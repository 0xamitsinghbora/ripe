import { useEffect, useRef } from "react";
import { useAuthSession } from "@/lib/auth/authClient";
import { useProfile } from "@/lib/db/hooks";
import { useEntitlementState } from "@/lib/pricing/entitlementStore";
import {
  identifyAnalyticsUser,
  resetAnalyticsUser,
  syncAnonymousAnalyticsProperties,
} from "./client";
import { setSentryUser } from "./sentry";

/**
 * Keeps PostHog person identity and domain properties synchronized with
 * the user's auth session, profile, and subscription entitlement.
 */
export function useAnalyticsSync(): void {
  const session = useAuthSession();
  const profile = useProfile();
  const entitlement = useEntitlementState();
  const prevUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const userId = session?.user.id ?? null;
    const entitlementSummary = {
      isPaid: entitlement.isPaid,
      plan: entitlement.plan,
      status: entitlement.status,
      source: entitlement.source,
    };

    if (userId) {
      setSentryUser(userId);
      identifyAnalyticsUser(
        userId,
        profile,
        entitlementSummary,
        session?.user.region,
      );
      prevUserIdRef.current = userId;
      return;
    }

    if (prevUserIdRef.current !== null) {
      setSentryUser(null);
      resetAnalyticsUser();
      prevUserIdRef.current = null;
    }

    syncAnonymousAnalyticsProperties(profile, entitlementSummary);
  }, [
    session?.user.id,
    session?.user.region,
    profile,
    entitlement.isPaid,
    entitlement.plan,
    entitlement.status,
    entitlement.source,
  ]);
}
