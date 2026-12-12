import { useMemo } from "react";
import { Linking, Platform } from "react-native";
import * as Application from "expo-application";
import Constants from "expo-constants";
import { useMMKVString } from "react-native-mmkv";
import Purchases, {
  LOG_LEVEL,
  PACKAGE_TYPE,
  PERIOD_UNIT,
  PURCHASES_ERROR_CODE,
  type CustomerInfo,
  type Period,
  type PurchasesEntitlementInfo,
  type PurchasesPackage,
} from "react-native-purchases";
import type { SubscriptionStatus } from "@/shared/api";
import * as api from "../api/client";
import { ApiRequestError } from "../api/errors";
import { ACCOUNT_KEY, getAccount } from "../api/session";
import { storage, subscribeToKey } from "../storage/mmkv";
import logError from "../utils/logError";
import { track, type PaywallSource } from "../analytics/events";

/**
 * Ripe Pro, bought through Google Play via RevenueCat.
 *
 * RevenueCat handles the store; the server decides who is Pro (it re-reads
 * RevenueCat with its secret key) and enforces the free allowance. This
 * module starts the purchases and mirrors the server's answer into MMKV
 * (`subscription`) so screens can render it reactively and offline.
 *
 * RevenueCat is logged in with the Ripe account id, so a purchase follows the
 * account (a guest who adds an email keeps Pro; another phone signing in to
 * the same email gets it too).
 */

const STATUS_KEY = "subscription";
/** The entitlement identifier set up in RevenueCat. */
const ENTITLEMENT = "pro";

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;
const androidApiKey = extra.revenueCatAndroidKey;

let configured = false;
let loggedInAs: string | null = null;

/** False without a RevenueCat key (or off Android): there's nothing to buy, so no paywall. */
export function isPurchasingAvailable(): boolean {
  return configured;
}

/** Starts RevenueCat and keeps it on the current account. Returns the cleanup. */
export function startSubscriptions(): () => void {
  void loadStatus();
  if (Platform.OS !== "android" || !androidApiKey) return () => undefined;

  if (__DEV__) void Purchases.setLogLevel(LOG_LEVEL.WARN);
  const accountId = getAccount()?.id;
  // Before the first guest account exists RevenueCat uses an anonymous id;
  // `followAccount` then logs in, which moves anything bought onto the account.
  Purchases.configure({ apiKey: androidApiKey, appUserID: accountId });
  configured = true;
  loggedInAs = accountId ?? null;

  // Renewals, expiries and purchases from another device arrive here.
  const onCustomerInfo = (info: CustomerInfo) => {
    if (hasEntitlement(info) !== (getSubscriptionStatus()?.isPro ?? false)) {
      void refreshSubscription();
    }
  };
  Purchases.addCustomerInfoUpdateListener(onCustomerInfo);
  const stopFollowing = subscribeToKey(ACCOUNT_KEY, () => void followAccount());
  void followAccount();

  return () => {
    Purchases.removeCustomerInfoUpdateListener(onCustomerInfo);
    stopFollowing();
  };
}

/** Sign-in, sign-out or a replaced guest changed the account: follow it. */
async function followAccount(): Promise<void> {
  const accountId = getAccount()?.id ?? null;
  if (!accountId) {
    // Signed out: the cached status was the previous account's.
    storage.delete(STATUS_KEY);
    return;
  }
  if (!configured || accountId === loggedInAs) return;
  loggedInAs = accountId;
  try {
    await Purchases.logIn(accountId);
  } catch (error) {
    loggedInAs = null;
    logError("RevenueCat logIn failed", error);
    return;
  }
  await refreshSubscription();
}

// --- Status -----------------------------------------------------------------

export function getSubscriptionStatus(): SubscriptionStatus | null {
  const raw = storage.getString(STATUS_KEY);
  return raw ? (JSON.parse(raw) as SubscriptionStatus) : null;
}

export function useSubscription(): SubscriptionStatus | null {
  const [raw] = useMMKVString(STATUS_KEY, storage);
  return useMemo(() => (raw ? (JSON.parse(raw) as SubscriptionStatus) : null), [raw]);
}

function saveStatus(status: SubscriptionStatus): void {
  storage.set(STATUS_KEY, JSON.stringify(status));
}

/** Reads the server's view without asking RevenueCat (cheap; on app start). */
async function loadStatus(): Promise<void> {
  try {
    saveStatus(await api.getSubscription());
  } catch (error) {
    if (!(error instanceof ApiRequestError && error.isTransient)) logError("load subscription failed", error);
  }
}

/** Has the server re-read RevenueCat. Falls back to the cached status offline. */
export async function refreshSubscription(): Promise<SubscriptionStatus | null> {
  try {
    const status = await api.refreshSubscription();
    saveStatus(status);
    return status;
  } catch (error) {
    if (!(error instanceof ApiRequestError && error.isTransient)) logError("refresh subscription failed", error);
    return getSubscriptionStatus();
  }
}

/** Every server error that means "the free allowance is used up: show the paywall". */
export function isPaymentRequired(error: unknown): boolean {
  return error instanceof ApiRequestError && error.code === "payment_required";
}

// --- Paywall ----------------------------------------------------------------

export type PaywallPlan = {
  id: string;
  period: "annual" | "monthly" | "other";
  /** Formatted by the store in the user's currency, e.g. "₹999.00". */
  price: string;
  priceAmount: number;
  pricePerMonth: string | null;
  /**
   * Free trial length when this user is eligible for it. Google Play only
   * returns the trial offer to people who haven't had one, so null means
   * "no trial for you" and the paywall says "Subscribe" instead.
   */
  trialDays: number | null;
  package: PurchasesPackage;
};

/** The plans in RevenueCat's current offering, annual first. */
export async function loadPaywallPlans(): Promise<PaywallPlan[]> {
  const offerings = await Purchases.getOfferings();
  const packages = offerings.current?.availablePackages ?? [];
  const plans = packages.map((pkg): PaywallPlan => {
    const product = pkg.product;
    const freePhase = product.defaultOption?.freePhase ?? null;
    return {
      id: pkg.identifier,
      period:
        pkg.packageType === PACKAGE_TYPE.ANNUAL
          ? "annual"
          : pkg.packageType === PACKAGE_TYPE.MONTHLY
            ? "monthly"
            : "other",
      price: product.priceString,
      priceAmount: product.price,
      pricePerMonth: product.pricePerMonthString,
      trialDays: freePhase ? periodDays(freePhase.billingPeriod) : null,
      package: pkg,
    };
  });
  const order = { annual: 0, monthly: 1, other: 2 };
  return plans.sort((a, b) => order[a.period] - order[b.period]);
}

/**
 * Buys a plan (starting its free trial when the user is eligible). Resolves
 * "cancelled" when the user backed out of Google Play's sheet; throws on a
 * real failure.
 */
export async function purchasePlan(plan: PaywallPlan, source: PaywallSource): Promise<"purchased" | "cancelled"> {
  const props = { source, package: plan.id, has_trial: plan.trialDays !== null };
  track("purchase_started", props);
  let customerInfo: CustomerInfo;
  try {
    ({ customerInfo } = await Purchases.purchasePackage(plan.package));
  } catch (error) {
    if (isCancelled(error)) {
      track("purchase_cancelled", { source, package: plan.id });
      return "cancelled";
    }
    track("purchase_failed", { source, package: plan.id });
    throw error;
  }
  track("purchase_completed", props);
  await settle(customerInfo);
  return "purchased";
}

/** Restores a purchase made on another phone or before a reinstall. Resolves whether Pro is now on. */
export async function restorePurchases(): Promise<boolean> {
  const customerInfo = await Purchases.restorePurchases();
  const isPro = await settle(customerInfo);
  track("purchases_restored", { is_pro: isPro });
  return isPro;
}

/** Opens Google Play's subscription page (cancel, change plan, update payment). */
export async function manageSubscription(): Promise<void> {
  let url: string | null = null;
  try {
    url = (await Purchases.getCustomerInfo()).managementURL;
  } catch (error) {
    logError("getCustomerInfo failed", error);
  }
  await Linking.openURL(
    url ?? `https://play.google.com/store/account/subscriptions?package=${Application.applicationId ?? ""}`
  );
}

/**
 * After a purchase or restore: the server re-reads RevenueCat. If it can't be
 * reached, trust the store's receipt for the UI until the next refresh (the
 * server still enforces the allowance until it has seen the purchase).
 */
async function settle(customerInfo: CustomerInfo): Promise<boolean> {
  const local = hasEntitlement(customerInfo);
  const status = await refreshSubscription();
  if (status?.isPro) return true;
  if (local) {
    // Present: `local` checked it. Typed as possibly missing for safety.
    const entitlement = customerInfo.entitlements.active[ENTITLEMENT] as PurchasesEntitlementInfo | undefined;
    saveStatus({
      isPro: true,
      expiresAt: entitlement?.expirationDate ? Date.parse(entitlement.expirationDate) : null,
      periodType: entitlement?.periodType === "TRIAL" ? "trial" : "normal",
      willRenew: entitlement?.willRenew ?? true,
      freePhotosLeft: null,
    });
  }
  return local;
}

function hasEntitlement(info: CustomerInfo): boolean {
  return ENTITLEMENT in info.entitlements.active;
}

function isCancelled(error: unknown): boolean {
  const e = error as { code?: unknown; userCancelled?: boolean | null } | null;
  return e?.userCancelled === true || e?.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR;
}

function periodDays(period: Period): number {
  switch (period.unit) {
    case PERIOD_UNIT.DAY:
      return period.value;
    case PERIOD_UNIT.WEEK:
      return period.value * 7;
    case PERIOD_UNIT.MONTH:
      return period.value * 30;
    case PERIOD_UNIT.YEAR:
      return period.value * 365;
    default:
      return period.value;
  }
}
