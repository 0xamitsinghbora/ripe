import assert from "node:assert/strict";
import { test } from "node:test";
import type { StorageLike } from "../storage/migrations";
import { computeEffectiveEntitlement, readLocalAiUsage, recordLocalAiScan, writeCachedEntitlement } from "./entitlementLogic";

function memoryStore(): StorageLike {
  const map = new Map<string, string | number | boolean>();
  return {
    getString: (k) => (typeof map.get(k) === "string" ? (map.get(k) as string) : undefined),
    getNumber: (k) => (typeof map.get(k) === "number" ? (map.get(k) as number) : undefined),
    set: (k, v) => {
      map.set(k, v);
    },
    delete: (k) => {
      map.delete(k);
    },
  };
}

void test("expired cached paid entitlement resets quota to free-tier limits", () => {
  const store = memoryStore();
  const expiry = new Date("2026-12-15T00:00:00.000Z");
  writeCachedEntitlement(
    store,
    {
      entitlement: {
        isPaid: true,
        plan: "pro_monthly",
        source: "play_store",
        status: "trialing",
        expiresAt: expiry.toISOString(),
      },
      quota: { tier: "paid", used: 2, limit: 10, remaining: 8, window: "daily" },
    },
    expiry.getTime() - 86_400_000,
  );

  // Before expiry: paid quota stays intact.
  const active = computeEffectiveEntitlement({ store, countryCode: "US", nowMs: expiry.getTime() - 1000 });
  assert.equal(active.isPaid, true);
  assert.equal(active.quota.tier, "paid");
  assert.equal(active.quota.limit, 10);

  // After expiry: status is expired and quota resets to free tier (never stale paid 10/day).
  const expired = computeEffectiveEntitlement({ store, countryCode: "US", nowMs: expiry.getTime() + 1000 });
  assert.equal(expired.isPaid, false);
  assert.equal(expired.status, "expired");
  assert.equal(expired.quota.tier, "tier1_free");
  assert.notEqual(expired.quota.limit, 10);

  const expiredIn = computeEffectiveEntitlement({ store, countryCode: "IN", nowMs: expiry.getTime() + 1000 });
  assert.equal(expiredIn.isPaid, false);
  assert.equal(expiredIn.quota.tier, "tier3_free");
  assert.notEqual(expiredIn.quota.limit, 10);
});

void test("local AI usage day key uses local calendar date instead of UTC midnight", () => {
  const store = memoryStore();
  // 2026-12-21 at 00:30 local time (still Dec 20 in UTC for IST)
  const early = new Date(2026, 11, 21, 0, 30, 0).getTime();
  recordLocalAiScan(store, early);
  const usage = readLocalAiUsage(store, early);
  assert.equal(usage.dayKey, "2026-12-21");
  assert.equal(usage.dayCount, 1);

  // Next local day 00:30 resets count cleanly
  const nextDay = new Date(2026, 11, 22, 0, 30, 0).getTime();
  const nextUsage = readLocalAiUsage(store, nextDay);
  assert.equal(nextUsage.dayKey, "2026-12-22");
  assert.equal(nextUsage.dayCount, 0);
});
