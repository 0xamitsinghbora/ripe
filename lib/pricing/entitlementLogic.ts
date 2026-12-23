import { ApiRequestError } from "@/lib/api/errors";
import type { StorageLike } from "@/lib/storage/types";
import type { MeResponse } from "@/shared/api";
import { DAY_MS } from "@/shared/math";
import { TIER_QUOTAS, isTier3Country } from "@/shared/pricing/catalog";

export const ENTITLEMENT_CACHE_KEY = "pricing.entitlement_cache";
export const LOCAL_AI_USAGE_KEY = "pricing.local_ai_usage";

export type CachedEntitlementSnapshot = {
  entitlement: MeResponse["entitlement"];
  quota: MeResponse["quota"];
  updatedAt: number;
};

export type LocalAiUsageState = {
  lifetimeCount: number;
  dayKey: string;
  dayCount: number;
  installedAt: number;
};

export type EffectiveEntitlementState = {
  isPaid: boolean;
  plan: string | null;
  source: string | null;
  status: string;
  expiresAt: string | null;
  quota: MeResponse["quota"];
  isSynced: boolean;
};

function localDayKey(nowMs: number): string {
  const d = new Date(nowMs);
  const year = String(d.getFullYear());
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function readCachedEntitlement(
  store: StorageLike,
): CachedEntitlementSnapshot | null {
  const raw = store.getString(ENTITLEMENT_CACHE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CachedEntitlementSnapshot> | null;
    if (parsed?.entitlement && parsed.quota) {
      return parsed as CachedEntitlementSnapshot;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeCachedEntitlement(
  store: StorageLike,
  snapshot: { entitlement: MeResponse["entitlement"]; quota: MeResponse["quota"] },
  nowMs = Date.now(),
): void {
  const payload: CachedEntitlementSnapshot = {
    entitlement: snapshot.entitlement,
    quota: snapshot.quota,
    updatedAt: nowMs,
  };
  store.set(ENTITLEMENT_CACHE_KEY, JSON.stringify(payload));
}

export function clearCachedEntitlement(store: StorageLike): void {
  store.delete(ENTITLEMENT_CACHE_KEY);
}

export function readLocalAiUsage(
  store: StorageLike,
  nowMs = Date.now(),
): LocalAiUsageState {
  const today = localDayKey(nowMs);
  const raw = store.getString(LOCAL_AI_USAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<LocalAiUsageState> | null;
      if (parsed && typeof parsed.lifetimeCount === "number") {
        const dayMatch = parsed.dayKey === today;
        return {
          lifetimeCount: Math.max(0, parsed.lifetimeCount),
          dayKey: today,
          dayCount: dayMatch ? Math.max(0, parsed.dayCount ?? 0) : 0,
          installedAt: typeof parsed.installedAt === "number" ? parsed.installedAt : nowMs,
        };
      }
    } catch {
      // Fall through to clean defaults.
    }
  }
  const initial: LocalAiUsageState = {
    lifetimeCount: 0,
    dayKey: today,
    dayCount: 0,
    installedAt: nowMs,
  };
  store.set(LOCAL_AI_USAGE_KEY, JSON.stringify(initial));
  return initial;
}

export function recordLocalAiScan(
  store: StorageLike,
  nowMs = Date.now(),
): LocalAiUsageState {
  const current = readLocalAiUsage(store, nowMs);
  const next: LocalAiUsageState = {
    ...current,
    dayKey: localDayKey(nowMs),
    dayCount: current.dayCount + 1,
    lifetimeCount: current.lifetimeCount + 1,
  };
  store.set(LOCAL_AI_USAGE_KEY, JSON.stringify(next));
  return next;
}

function computeFreeQuota(
  store: StorageLike,
  countryCode: string,
  nowMs: number,
): MeResponse["quota"] {
  const usage = readLocalAiUsage(store, nowMs);
  if (isTier3Country(countryCode)) {
    const ageDays = Math.floor((nowMs - usage.installedAt) / DAY_MS);
    const limit =
      ageDays < TIER_QUOTAS.tier3HabitWindowDays ? TIER_QUOTAS.tier3DailyFreeLimit : 0;
    return {
      tier: "tier3_free",
      used: usage.dayCount,
      limit,
      remaining: Math.max(0, limit - usage.dayCount),
      window: "daily",
    };
  }
  return {
    tier: "tier1_free",
    used: usage.lifetimeCount,
    limit: TIER_QUOTAS.tier1LifetimeFreeLimit,
    remaining: Math.max(0, TIER_QUOTAS.tier1LifetimeFreeLimit - usage.lifetimeCount),
    window: "lifetime",
  };
}

export function computeEffectiveEntitlement(params: {
  store: StorageLike;
  countryCode: string;
  nowMs?: number;
}): EffectiveEntitlementState {
  const nowMs = params.nowMs ?? Date.now();
  const cached = readCachedEntitlement(params.store);
  if (cached) {
    const expired =
      cached.entitlement.expiresAt !== null &&
      new Date(cached.entitlement.expiresAt).getTime() <= nowMs;
    const isPaid = cached.entitlement.isPaid && !expired;
    return {
      isPaid,
      plan: isPaid ? cached.entitlement.plan : null,
      source: isPaid ? cached.entitlement.source : null,
      status: isPaid ? cached.entitlement.status : expired ? "expired" : "free",
      expiresAt: cached.entitlement.expiresAt,
      quota: expired ? computeFreeQuota(params.store, params.countryCode, nowMs) : cached.quota,
      isSynced: true,
    };
  }

  return {
    isPaid: false,
    plan: null,
    source: null,
    status: "free",
    expiresAt: null,
    quota: computeFreeQuota(params.store, params.countryCode, nowMs),
    isSynced: false,
  };
}

export type PaywallGateReason = "pro_required" | "quota_exhausted";

/** Maps server 403/429 quota or entitlement errors into a paywall gate reason. */
export function getPaywallGateReason(error: unknown): PaywallGateReason | null {
  if (!(error instanceof ApiRequestError)) return null;
  if (error.code === "forbidden") {
    return error.message.toLowerCase().includes("ripe pro") ? "pro_required" : "quota_exhausted";
  }
  if (error.code === "rate_limited") {
    return "quota_exhausted";
  }
  return null;
}
