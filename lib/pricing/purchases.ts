import Constants from "expo-constants";
import * as Linking from "expo-linking";
import { Platform } from "react-native";
import type { CustomerInfo, PurchasesOffering, PurchasesPackage } from "react-native-purchases";
import * as api from "@/lib/api/client";
import { readAuthSession } from "@/lib/auth/sessionStore";
import { storage } from "@/lib/storage/mmkv";
import type { BillingConfigResponse } from "@/shared/api";
import {
  PRO_ENTITLEMENT_ID,
  TIER_QUOTAS,
  getPaywallOffering,
  type PaywallOffering,
  type PricingPlan,
  type SkuId,
} from "@/shared/pricing/catalog";
import { refreshEntitlementFromServer, writeCachedEntitlement } from "./entitlementStore";

type PurchasesModule = typeof import("react-native-purchases");

let purchasesConfigured = false;
let listenerRegistered = false;

function getRevenueCatApiKey(): string | undefined {
  const extra = Constants.expoConfig?.extra as
    | { revenuecat?: { iosApiKey?: string; androidApiKey?: string } }
    | undefined;
  if (Platform.OS === "ios") return extra?.revenuecat?.iosApiKey?.trim() || undefined;
  if (Platform.OS === "android") return extra?.revenuecat?.androidApiKey?.trim() || undefined;
  return undefined;
}

async function loadPurchasesSdk(): Promise<PurchasesModule["default"] | null> {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return null;
  try {
    const mod = (await import("react-native-purchases")) as PurchasesModule & {
      default?: PurchasesModule["default"];
    };
    return mod.default ?? null;
  } catch {
    return null;
  }
}

export function isNativePurchasesConfigured(): boolean {
  return Boolean(getRevenueCatApiKey());
}

/**
 * Configures RevenueCat when a platform API key is provided. Safe no-op in
 * Expo Go, web, tests, and local builds without store keys.
 */
export async function configurePurchases(appUserId?: string): Promise<boolean> {
  const apiKey = getRevenueCatApiKey();
  if (!apiKey) return false;
  const Purchases = await loadPurchasesSdk();
  if (!Purchases) return false;

  try {
    if (!purchasesConfigured) {
      Purchases.configure({
        apiKey,
        appUserID: appUserId ?? readAuthSession(storage)?.user.id ?? null,
      });
      purchasesConfigured = true;
    }
    if (!listenerRegistered) {
      listenerRegistered = true;
      Purchases.addCustomerInfoUpdateListener(() => {
        void refreshEntitlementFromServer().catch(() => undefined);
      });
    }
    return true;
  } catch {
    return false;
  }
}

function cacheLocalRevenueCatEntitlement(customerInfo: CustomerInfo): void {
  const activeMap = customerInfo.entitlements.active as Record<
    string,
    CustomerInfo["entitlements"]["active"][string] | undefined
  >;
  const active = activeMap[PRO_ENTITLEMENT_ID];
  if (!active) return;
  writeCachedEntitlement(storage, {
    entitlement: {
      isPaid: true,
      plan: active.productIdentifier || null,
      source: "revenuecat",
      status: active.periodType === "TRIAL" ? "trialing" : "active",
      expiresAt: active.expirationDate ?? null,
    },
    quota: {
      tier: "paid",
      used: 0,
      limit: TIER_QUOTAS.paidDailyAiLimit,
      remaining: TIER_QUOTAS.paidDailyAiLimit,
      window: "daily",
    },
  });
}

export async function identifyPurchasesUser(userId: string): Promise<boolean> {
  const ready = await configurePurchases(userId);
  if (!ready) return false;
  const Purchases = await loadPurchasesSdk();
  if (!Purchases) return false;
  try {
    await Purchases.logIn(userId);
    return true;
  } catch {
    // Non-fatal in dev builds without Play/StoreKit setup.
    return false;
  }
}

export async function resetPurchasesUser(): Promise<void> {
  if (!purchasesConfigured) return;
  const Purchases = await loadPurchasesSdk();
  if (!Purchases) return;
  try {
    await Purchases.logOut();
  } catch {
    // Non-fatal.
  }
}

export type ResolvedPaywallPlan = PricingPlan & {
  rcPackage?: PurchasesPackage;
  storePriceFormatted?: string;
};

export type LoadedPaywallData = {
  offering: PaywallOffering;
  plans: ResolvedPaywallPlan[];
  providers: BillingConfigResponse["providers"];
  nativeStoreReady: boolean;
};

function matchPackageToSku(
  rcOffering: PurchasesOffering | null,
  skuId: SkuId,
): PurchasesPackage | undefined {
  if (!rcOffering) return undefined;
  return rcOffering.availablePackages.find(
    (pkg) => pkg.product.identifier === skuId || pkg.identifier === skuId,
  );
}

/**
 * Loads regional pricing from the shared matrix + server config, and overlays
 * live RevenueCat StoreKit / Google Play prices when available.
 */
export async function loadPaywallData(countryCode: string): Promise<LoadedPaywallData> {
  let offering = getPaywallOffering(countryCode);
  let providers: BillingConfigResponse["providers"] = {
    revenuecat: isNativePurchasesConfigured(),
    stripe: false,
    razorpay: false,
  };

  try {
    const serverConfig = await api.getBillingConfig(countryCode);
    offering = serverConfig.offering;
    providers = serverConfig.providers;
    if (serverConfig.entitlement && serverConfig.quota) {
      writeCachedEntitlement(storage, {
        entitlement: serverConfig.entitlement,
        quota: serverConfig.quota,
      });
    }
  } catch {
    // Offline fallback uses the bundled regional pricing matrix.
  }

  let rcOffering: PurchasesOffering | null = null;
  let nativeStoreReady = false;
  if (await configurePurchases()) {
    const Purchases = await loadPurchasesSdk();
    if (Purchases) {
      try {
        const offerings = await Purchases.getOfferings();
        rcOffering = offerings.current ?? null;
        nativeStoreReady = Boolean(rcOffering && rcOffering.availablePackages.length > 0);
      } catch {
        nativeStoreReady = false;
      }
    }
  }

  const plans: ResolvedPaywallPlan[] = offering.plans.map((plan) => {
    const rcPackage = matchPackageToSku(rcOffering, plan.skuId);
    return {
      ...plan,
      rcPackage,
      storePriceFormatted: rcPackage?.product.priceString,
    };
  });

  return {
    offering,
    plans,
    providers,
    nativeStoreReady,
  };
}

export type PurchaseAttemptResult =
  | { status: "purchased" }
  | { status: "cancelled" }
  | { status: "opened_web_checkout"; checkoutUrl: string }
  | { status: "auth_required"; message: string }
  | { status: "unavailable"; message: string };

export async function purchasePaywallPlan(params: {
  plan: ResolvedPaywallPlan;
  countryCode: string;
  preferWebCheckout?: boolean;
}): Promise<PurchaseAttemptResult> {
  const { plan, countryCode, preferWebCheckout } = params;

  if (!preferWebCheckout && plan.rcPackage) {
    const Purchases = await loadPurchasesSdk();
    if (Purchases) {
      try {
        const result = await Purchases.purchasePackage(plan.rcPackage);
        const hasPro = Boolean(result.customerInfo.entitlements.active[PRO_ENTITLEMENT_ID]);
        if (hasPro && readAuthSession(storage)?.token) {
          const synced = await api.syncBillingEntitlement({
            source: "revenuecat",
            productId: plan.skuId,
            rcAppUserId: result.customerInfo.originalAppUserId,
          });
          writeCachedEntitlement(storage, {
            entitlement: synced.entitlement,
            quota: synced.quota,
          });
        } else if (hasPro) {
          cacheLocalRevenueCatEntitlement(result.customerInfo);
        }
        return { status: "purchased" };
      } catch (err) {
        const rec = err as { userCancelled?: boolean } | null;
        if (rec?.userCancelled) return { status: "cancelled" };
        throw err;
      }
    }
  }

  const session = readAuthSession(storage);
  if (!session?.token) {
    return {
      status: "auth_required",
      message: "Sign in in Profile first so your Ripe Pro subscription syncs to your account.",
    };
  }

  try {
    const res = await api.createBillingCheckout({
      skuId: plan.skuId,
      countryCode,
      successUrl: Linking.createURL("/app/(settings)/pro", { queryParams: { checkout: "success" } }),
      cancelUrl: Linking.createURL("/app/(settings)/pro", { queryParams: { checkout: "cancel" } }),
    });
    await Linking.openURL(res.checkoutUrl);
    return { status: "opened_web_checkout", checkoutUrl: res.checkoutUrl };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Store billing is not configured on this build yet.";
    return { status: "unavailable", message: msg };
  }
}

export async function restorePaywallPurchases(): Promise<{
  restored: boolean;
  isPaid: boolean;
}> {
  let restoredViaRc = false;
  let restoredCustomerInfo: CustomerInfo | null = null;
  if (await configurePurchases()) {
    const Purchases = await loadPurchasesSdk();
    if (Purchases) {
      try {
        const info = await Purchases.restorePurchases();
        restoredCustomerInfo = info;
        restoredViaRc = Boolean(info.entitlements.active[PRO_ENTITLEMENT_ID]);
      } catch {
        // Fall through to server sync.
      }
    }
  }

  const session = readAuthSession(storage);
  if (session?.token) {
    const synced = await api.syncBillingEntitlement({ source: "revenuecat" });
    writeCachedEntitlement(storage, {
      entitlement: synced.entitlement,
      quota: synced.quota,
    });
    return { restored: synced.entitlement.isPaid || restoredViaRc, isPaid: synced.entitlement.isPaid };
  }

  if (restoredViaRc && restoredCustomerInfo) {
    cacheLocalRevenueCatEntitlement(restoredCustomerInfo);
  }
  return { restored: restoredViaRc, isPaid: restoredViaRc };
}
