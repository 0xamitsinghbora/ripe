import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Toast } from "@/components/ui/Toast";
import * as api from "@/lib/api/client";
import { trackEvent } from "@/lib/analytics";
import { useAuthSession } from "@/lib/auth/authClient";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { useProfile } from "@/lib/db/hooks";
import { useEntitlementState } from "@/lib/pricing/entitlementStore";
import {
  loadPaywallData,
  purchasePaywallPlan,
  restorePaywallPurchases,
  type LoadedPaywallData,
  type ResolvedPaywallPlan,
} from "@/lib/pricing/purchases";
import { usePricingCountryCode } from "@/lib/pricing/region";
import { haptic } from "@/lib/ui/haptics";
import safeGoBack from "@/lib/ui/safeGoBack";
import { getPaywallOffering, TIER_QUOTAS, type SkuId } from "@/shared/pricing/catalog";

export type PaywallParams = {
  reason?: string;
  feature?: string;
  checkoutStatus?: string;
};

/** Plans, prices and purchases for the Ripe Pro screen. */
export default function usePaywall({ reason, feature, checkoutStatus }: PaywallParams) {
  const router = useRouter();
  const profileCountry = useProfile().data?.country;
  const session = useAuthSession();
  const entitlement = useEntitlementState();
  const { countryCode, market, hasOverride, setCountryOverride } =
    usePricingCountryCode(profileCountry);

  const [paywallData, setPaywallData] = useState<LoadedPaywallData>(() => {
    const initial = getPaywallOffering(countryCode);
    return {
      offering: initial,
      plans: initial.plans,
      providers: { revenuecat: false, stripe: false, razorpay: false },
      nativeStoreReady: false,
    };
  });
  const [selectedSku, setSelectedSku] = useState<SkuId>(() => {
    const def = paywallData.plans.find((p) => p.isDefaultSelected) ?? paywallData.plans[0];
    return def.skuId;
  });
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [regionSheetOpen, setRegionSheetOpen] = useState(false);

  const refreshPaywall = useCallback(async (code: string) => {
    const loaded = await loadPaywallData(code);
    setPaywallData(loaded);
    setSelectedSku((prev) => {
      if (loaded.plans.some((p) => p.skuId === prev)) return prev;
      return (loaded.plans.find((p) => p.isDefaultSelected) ?? loaded.plans[0]).skuId;
    });
  }, []);

  useEffect(() => {
    void refreshPaywall(countryCode);
  }, [countryCode, refreshPaywall]);

  const { refresh: refreshEntitlement } = entitlement;
  const checkoutHandledRef = useRef(false);
  useEffect(() => {
    if (checkoutStatus !== "success" || checkoutHandledRef.current) return;
    checkoutHandledRef.current = true;
    void refreshEntitlement().then(() => {
      Toast.show({ text: "Welcome to Ripe Pro", variant: "success" });
    });
  }, [checkoutStatus, refreshEntitlement]);

  const offering = paywallData.offering;
  const plans = paywallData.plans;
  const paywallViewedRef = useRef(false);
  useEffect(() => {
    if (paywallViewedRef.current) return;
    paywallViewedRef.current = true;
    trackEvent("paywall_viewed", {
      reason,
      feature,
      country_code: countryCode,
      is_tier3: offering.isTier3,
      is_paid: entitlement.isPaid,
    });
  }, [countryCode, entitlement.isPaid, feature, offering.isTier3, reason]);
  const selectedPlan = useMemo<ResolvedPaywallPlan>(
    () => plans.find((p) => p.skuId === selectedSku) ?? plans[0],
    [plans, selectedSku],
  );

  const webCheckoutEnabled =
    offering.preferredWebProvider === "razorpay"
      ? paywallData.providers.razorpay
      : paywallData.providers.stripe;

  const contextMessage = useMemo(() => {
    if (feature === "batch_prep") {
      return "Sunday batch prep is part of Ripe Pro.";
    }
    if (feature === "craving") {
      return "Recipes from a craving or a link are part of Ripe Pro.";
    }
    if (feature === "coach") {
      return "You've used your free questions to the coach.";
    }
    if (feature === "skin") {
      return "Skin-aware meal plans and routines are part of Ripe Pro.";
    }
    if (reason === "quota") {
      return offering.isTier3
        ? "You've used today's free AI scan."
        : `You've used your ${TIER_QUOTAS.tier1LifetimeFreeLimit} free AI meal scans.`;
    }
    return null;
  }, [feature, offering.isTier3, reason]);

  const handleSelectRegion = useCallback(
    (code: string | null) => {
      setCountryOverride(code);
      if (code && session?.token) {
        void api.updateUserRegion(code).then(() => entitlement.refresh()).catch(() => undefined);
      }
    },
    [entitlement, session?.token, setCountryOverride],
  );

  const handlePurchase = async (preferWebCheckout = false) => {
    if (busy || restoring) return;
    setBusy(true);
    setError(null);
    const channel: "native_iap" | "web_checkout" =
      !preferWebCheckout && selectedPlan.rcPackage ? "native_iap" : "web_checkout";
    trackEvent("checkout_started", {
      sku_id: selectedPlan.skuId,
      channel,
      country_code: countryCode,
    });
    try {
      const result = await purchasePaywallPlan({
        plan: selectedPlan,
        countryCode,
        preferWebCheckout,
      });
      trackEvent("checkout_completed", {
        sku_id: selectedPlan.skuId,
        channel,
        status: result.status,
      });
      if (result.status === "purchased") {
        await entitlement.refresh();
        haptic.success();
        Toast.show({ text: "Ripe Pro is now active", variant: "success" });
        safeGoBack(router, "/app/(tabs)/profile");
      } else if (result.status === "opened_web_checkout") {
        Toast.show({ text: "Complete checkout in your browser, then return to Ripe.", variant: "default" });
      } else if (result.status === "auth_required") {
        openAuthSheet({
          reason: result.message,
          onSignedIn: () => {
            void entitlement.refresh();
          },
        });
      } else if (result.status === "unavailable") {
        setError(result.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Purchase could not be completed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async () => {
    if (busy || restoring) return;
    setRestoring(true);
    setError(null);
    try {
      const res = await restorePaywallPurchases();
      trackEvent("purchases_restored", { is_paid: res.isPaid });
      await entitlement.refresh();
      if (res.isPaid) {
        haptic.success();
        Toast.show({ text: "Ripe Pro subscription restored.", variant: "success" });
        safeGoBack(router, "/app/(tabs)/profile");
      } else {
        Toast.show({ text: "No active Ripe Pro subscription found.", variant: "default" });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not restore purchases right now.");
    } finally {
      setRestoring(false);
    }
  };

  const selectPlan = (plan: ResolvedPaywallPlan) => {
    haptic.selection();
    setSelectedSku(plan.skuId);
    trackEvent("paywall_plan_selected", {
      sku_id: plan.skuId,
      kind: plan.kind,
      period: plan.period,
      price_amount: plan.priceAmount,
      currency: market.currencyCode,
    });
  };

  return {
    entitlement,
    market,
    hasOverride,
    offering,
    plans,
    selectedPlan,
    selectPlan,
    webCheckoutEnabled,
    contextMessage,
    selectRegion: handleSelectRegion,
    purchase: handlePurchase,
    restore: handleRestore,
    busy,
    restoring,
    error,
    clearError: () => {
      setError(null);
    },
    regionSheetOpen,
    setRegionSheetOpen,
  };
}
