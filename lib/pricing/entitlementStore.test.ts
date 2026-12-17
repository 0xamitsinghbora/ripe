import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ApiRequestError } from "@/lib/api/errors";
import type { StorageLike } from "@/lib/storage/migrations";
import {
  clearCachedEntitlement,
  computeEffectiveEntitlement,
  getPaywallGateReason,
  recordLocalAiScan,
  writeCachedEntitlement,
} from "./entitlementLogic";

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string | number | boolean>();
  return {
    getString: (k) => {
      const v = map.get(k);
      return typeof v === "string" ? v : undefined;
    },
    getNumber: (k) => {
      const v = map.get(k);
      return typeof v === "number" ? v : undefined;
    },
    set: (k, v) => {
      map.set(k, v);
    },
    delete: (k) => {
      map.delete(k);
    },
  };
}

describe("pricing entitlement store", () => {
  test("computes Tier-1 3 lifetime free scans and Tier-3 1/day 14-day habit window locally", () => {
    const store = createMemoryStorage();
    const day1 = Date.UTC(2026, 0, 1, 10, 0, 0);

    const usStart = computeEffectiveEntitlement({ store, countryCode: "US", nowMs: day1 });
    assert.equal(usStart.isPaid, false);
    assert.equal(usStart.quota.tier, "tier1_free");
    assert.equal(usStart.quota.remaining, 3);

    recordLocalAiScan(store, day1);
    recordLocalAiScan(store, day1);
    recordLocalAiScan(store, day1);
    const usAfter3 = computeEffectiveEntitlement({ store, countryCode: "US", nowMs: day1 });
    assert.equal(usAfter3.quota.remaining, 0);

    const storeIn = createMemoryStorage();
    const inDay1 = computeEffectiveEntitlement({ store: storeIn, countryCode: "IN", nowMs: day1 });
    assert.equal(inDay1.quota.tier, "tier3_free");
    assert.equal(inDay1.quota.limit, 1);
    assert.equal(inDay1.quota.remaining, 1);

    recordLocalAiScan(storeIn, day1);
    const inAfter1 = computeEffectiveEntitlement({ store: storeIn, countryCode: "IN", nowMs: day1 });
    assert.equal(inAfter1.quota.remaining, 0);

    const day16 = day1 + 15 * 86_400_000;
    const inDay16 = computeEffectiveEntitlement({ store: storeIn, countryCode: "IN", nowMs: day16 });
    assert.equal(inDay16.quota.limit, 0);
    assert.equal(inDay16.quota.remaining, 0);
  });

  test("prefers synced server entitlement and handles expiry + clearing", () => {
    const store = createMemoryStorage();
    const now = Date.UTC(2026, 5, 1);
    writeCachedEntitlement(
      store,
      {
        entitlement: {
          isPaid: true,
          plan: "healthos_pro_annual_14dtrial_v1",
          source: "revenuecat",
          status: "trialing",
          expiresAt: new Date(now + 10 * 86_400_000).toISOString(),
        },
        quota: {
          tier: "paid",
          used: 2,
          limit: 10,
          remaining: 8,
          window: "daily",
        },
      },
      now,
    );

    const paid = computeEffectiveEntitlement({ store, countryCode: "US", nowMs: now });
    assert.equal(paid.isPaid, true);
    assert.equal(paid.isSynced, true);
    assert.equal(paid.quota.remaining, 8);

    const expired = computeEffectiveEntitlement({
      store,
      countryCode: "US",
      nowMs: now + 11 * 86_400_000,
    });
    assert.equal(expired.isPaid, false);
    assert.equal(expired.status, "expired");

    clearCachedEntitlement(store);
    const reset = computeEffectiveEntitlement({ store, countryCode: "US", nowMs: now });
    assert.equal(reset.isSynced, false);
  });

  test("classifies forbidden and rate_limited API errors into paywall gate reasons", () => {
    assert.equal(
      getPaywallGateReason(new ApiRequestError("forbidden", "Batch prep timelines require Ripe Pro.", 403)),
      "pro_required",
    );
    assert.equal(
      getPaywallGateReason(new ApiRequestError("forbidden", "You've used all 3 lifetime free AI scans.", 403)),
      "quota_exhausted",
    );
    assert.equal(
      getPaywallGateReason(new ApiRequestError("rate_limited", "Daily AI limit reached.", 429)),
      "quota_exhausted",
    );
    assert.equal(getPaywallGateReason(new ApiRequestError("offline", "Offline")), null);
  });
});
