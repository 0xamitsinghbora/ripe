import { useCallback, useEffect, useState } from "react";
import * as api from "@/lib/api/client";
import { AUTH_SESSION_KEY, readAuthSession } from "@/lib/auth/sessionStore";
import { useProfile } from "@/lib/db/hooks";
import { storage, subscribeToKey } from "@/lib/storage/mmkv";
import type { MeResponse } from "@/shared/api";
import { TIER_QUOTAS } from "@/shared/pricing/catalog";
import {
  ENTITLEMENT_CACHE_KEY,
  LOCAL_AI_USAGE_KEY,
  clearCachedEntitlement,
  computeEffectiveEntitlement,
  getPaywallGateReason,
  readCachedEntitlement,
  readLocalAiUsage,
  recordLocalAiScan as recordLocalAiScanInStore,
  writeCachedEntitlement,
  type EffectiveEntitlementState,
} from "./entitlementLogic";
import { PRICING_COUNTRY_OVERRIDE_KEY, detectPricingCountryCode } from "./region";

export {
  ENTITLEMENT_CACHE_KEY,
  LOCAL_AI_USAGE_KEY,
  clearCachedEntitlement,
  computeEffectiveEntitlement,
  getPaywallGateReason,
  readCachedEntitlement,
  readLocalAiUsage,
  writeCachedEntitlement,
  type EffectiveEntitlementState,
};

export function recordLocalAiScan(nowMs = Date.now()) {
  return recordLocalAiScanInStore(storage, nowMs);
}

export async function refreshEntitlementFromServer(): Promise<MeResponse | null> {
  const session = readAuthSession(storage);
  if (!session?.token) {
    const health = await api.getHealth();
    if (health.everyonePro) {
      writeCachedEntitlement(storage, {
        entitlement: {
          isPaid: true,
          plan: null,
          source: "promo",
          status: "active",
          expiresAt: null,
        },
        quota: {
          tier: "paid",
          used: 0,
          limit: TIER_QUOTAS.paidDailyAiLimit,
          remaining: TIER_QUOTAS.paidDailyAiLimit,
          window: "daily",
        },
      });
    } else if (readCachedEntitlement(storage)?.entitlement.source === "promo") {
      clearCachedEntitlement(storage);
    }
    return null;
  }
  const me = await api.getMe();
  writeCachedEntitlement(storage, { entitlement: me.entitlement, quota: me.quota });
  return me;
}

export function useEntitlementState(): EffectiveEntitlementState & {
  countryCode: string;
  refreshing: boolean;
  refresh: () => Promise<void>;
} {
  const profileCountry = useProfile().data?.country;
  const [countryCode, setCountryCode] = useState(() => detectPricingCountryCode(profileCountry));
  const [state, setState] = useState<EffectiveEntitlementState>(() =>
    computeEffectiveEntitlement({
      store: storage,
      countryCode: detectPricingCountryCode(profileCountry),
    }),
  );
  const [refreshing, setRefreshing] = useState(false);

  const recompute = useCallback(() => {
    const nextCountry = detectPricingCountryCode(profileCountry);
    setCountryCode(nextCountry);
    setState(computeEffectiveEntitlement({ store: storage, countryCode: nextCountry }));
  }, [profileCountry]);

  useEffect(() => {
    recompute();
    const unsubs = [
      subscribeToKey(ENTITLEMENT_CACHE_KEY, recompute),
      subscribeToKey(LOCAL_AI_USAGE_KEY, recompute),
      subscribeToKey(PRICING_COUNTRY_OVERRIDE_KEY, recompute),
      subscribeToKey(AUTH_SESSION_KEY, recompute),
    ];
    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [recompute]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshEntitlementFromServer();
    } catch {
      // Keep cached/local state when offline.
    } finally {
      setRefreshing(false);
    }
  }, []);

  return {
    ...state,
    countryCode,
    refreshing,
    refresh,
  };
}
