import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { eq } from "drizzle-orm";
import { mcpInboxItems, subscriptions, user as userTable } from "../src/db/schema";
import { ApiError } from "../src/http";
import { createSharedRateLimiter } from "../src/rateLimit";
import {
  checkAndConsumeAiQuota,
  checkGlobalDailyAiBudget,
  getQuotaSnapshot,
  refundAiQuota,
  setEveryonePro,
  upsertSubscription,
} from "../src/services/entitlements";
import type { ValkeyClient } from "../src/services/valkey";
import { openTestDb } from "./helpers";

/**
 * Atomic in-memory Valkey stand-in simulating single-threaded Redis/Valkey semantics
 * with async yield boundaries so concurrent Promise.all callers genuinely interleave.
 */
function createAtomicValkeyDouble(): ValkeyClient {
  const store = new Map<string, string>();
  const client = {
    status: "ready",
    get: async (key: string) => {
      await Promise.resolve();
      return store.get(key) ?? null;
    },
    set: async (key: string, value: string) => {
      await Promise.resolve();
      store.set(key, value);
      return "OK";
    },
    del: async (key: string) => {
      await Promise.resolve();
      return store.delete(key) ? 1 : 0;
    },
    incr: async (key: string) => {
      await Promise.resolve();
      const next = (Number.parseInt(store.get(key) ?? "0", 10) || 0) + 1;
      store.set(key, String(next));
      return next;
    },
    decr: async (key: string) => {
      await Promise.resolve();
      const next = (Number.parseInt(store.get(key) ?? "0", 10) || 0) - 1;
      store.set(key, String(next));
      return next;
    },
    expire: async () => {
      await Promise.resolve();
      return 1;
    },
    pexpire: async () => {
      await Promise.resolve();
      return 1;
    },
    lrange: async () => {
      await Promise.resolve();
      return [];
    },
    ltrim: async () => {
      await Promise.resolve();
      return "OK";
    },
    rpush: async () => {
      await Promise.resolve();
      return 1;
    },
  };
  return client as unknown as ValkeyClient;
}

describe("concurrent AI quota & idempotency races", () => {
  test("strictly enforces Tier-3 daily quota (1/day) under parallel Valkey race", async () => {
    setEveryonePro(false);
    const { db, close } = await openTestDb();
    try {
      const valkey = createAtomicValkeyDouble();
      const now = new Date("2026-12-25T12:00:00Z");
      const user = {
        id: "u_t3",
        email: "t3@example.com",
        name: "India Free",
        region: "IN",
        createdAt: new Date(now.getTime() - 2 * 86_400_000),
      };
      await db.insert(userTable).values({ id: user.id, email: user.email, name: user.name, region: user.region });

      const outcomes = await Promise.allSettled(
        Array.from({ length: 10 }, () => checkAndConsumeAiQuota({ db, valkey, user, now })),
      );
      const ok = outcomes.filter((o) => o.status === "fulfilled");
      const rejected = outcomes.filter(
        (o): o is PromiseRejectedResult => o.status === "rejected",
      );
      assert.equal(ok.length, 1);
      assert.equal(rejected.length, 9);
      for (const r of rejected) {
        assert.ok(r.reason instanceof ApiError);
        assert.equal(r.reason.code, "rate_limited");
      }

      // Refund never goes negative even when called concurrently.
      await Promise.all([
        refundAiQuota({ db, valkey, user, now }),
        refundAiQuota({ db, valkey, user, now }),
        refundAiQuota({ db, valkey, user, now }),
      ]);
      const snap = await getQuotaSnapshot({ db, valkey, user, now });
      assert.equal(snap.used, 0);
      assert.equal(snap.remaining, 1);
    } finally {
      await close();
    }
  });

  test("strictly enforces paid daily quota (10/day) and Tier-1 lifetime quota (3) under parallel race", async () => {
    setEveryonePro(false);
    const { db, close } = await openTestDb();
    try {
      const valkey = createAtomicValkeyDouble();
      const now = new Date("2026-12-25T12:00:00Z");
      const paidUser = { id: "u_paid", email: "paid@example.com", name: "Paid", region: "US", createdAt: now };
      const freeUser = { id: "u_t1", email: "t1@example.com", name: "Tier1", region: "US", createdAt: now };
      await db.insert(userTable).values([
        { id: paidUser.id, email: paidUser.email, name: paidUser.name, region: paidUser.region },
        { id: freeUser.id, email: freeUser.email, name: freeUser.name, region: freeUser.region },
      ]);
      await upsertSubscription(db, valkey, {
        userId: paidUser.id,
        source: "revenuecat",
        externalId: "rc_1",
        productId: "ripe_annual",
        status: "active",
        expiresAt: new Date(now.getTime() + 86_400_000),
        rawPayload: {},
      });

      const paidResults = await Promise.allSettled(
        Array.from({ length: 16 }, () => checkAndConsumeAiQuota({ db, valkey, user: paidUser, now })),
      );
      assert.equal(paidResults.filter((r) => r.status === "fulfilled").length, 10);
      assert.equal(paidResults.filter((r) => r.status === "rejected").length, 6);

      const freeResults = await Promise.allSettled(
        Array.from({ length: 10 }, () => checkAndConsumeAiQuota({ db, valkey, user: freeUser, now })),
      );
      assert.equal(freeResults.filter((r) => r.status === "fulfilled").length, 3);
      const freeRejected = freeResults.filter(
        (r): r is PromiseRejectedResult => r.status === "rejected",
      );
      assert.equal(freeRejected.length, 7);
      for (const r of freeRejected) {
        assert.ok(r.reason instanceof ApiError);
        assert.equal(r.reason.code, "forbidden");
      }
    } finally {
      await close();
    }
  });

  test("deduplicates concurrent subscription upserts and inbox idempotency keys", async () => {
    const { db, close } = await openTestDb();
    try {
      const valkey = createAtomicValkeyDouble();
      await db.insert(userTable).values({ id: "u_idem", email: "idem@example.com", name: "Idem", region: "US" });

      await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          upsertSubscription(db, valkey, {
            userId: "u_idem",
            source: "stripe",
            externalId: `sub_${i}`,
            productId: "ripe_annual",
            status: "active",
            expiresAt: new Date(Date.now() + 86_400_000),
            rawPayload: { attempt: i },
          }),
        ),
      );
      const subRows = await db.select().from(subscriptions).where(eq(subscriptions.userId, "u_idem"));
      assert.equal(subRows.length, 1);

      const inserts = await Promise.all(
        Array.from({ length: 6 }, () =>
          db
            .insert(mcpInboxItems)
            .values({
              userId: "u_idem",
              kind: "meal_log",
              idempotencyKey: "meal-race-key",
              payload: { name: "Oats" },
              sourceHost: "chatgpt",
            })
            .onConflictDoNothing()
            .returning({ id: mcpInboxItems.id }),
        ),
      );
      assert.equal(inserts.filter((rows) => rows.length === 1).length, 1);
      const stored = await db.select().from(mcpInboxItems).where(eq(mcpInboxItems.userId, "u_idem"));
      assert.equal(stored.length, 1);
    } finally {
      await close();
    }
  });

  test("enforces global daily budget and shared Valkey rate limiter atomically", async () => {
    const valkey = createAtomicValkeyDouble();
    const now = new Date("2026-12-25T12:00:00Z");

    const budgetResults = await Promise.allSettled(
      Array.from({ length: 12 }, () => checkGlobalDailyAiBudget({ valkey, limit: 5, now })),
    );
    assert.equal(budgetResults.filter((r) => r.status === "fulfilled").length, 5);
    assert.equal(budgetResults.filter((r) => r.status === "rejected").length, 7);

    const limiter = createSharedRateLimiter({ limit: 4, windowMs: 60_000, prefix: "race", valkey });
    const rlResults = await Promise.allSettled(Array.from({ length: 10 }, () => limiter("user:u_1")));
    assert.equal(rlResults.filter((r) => r.status === "fulfilled").length, 4);
    assert.equal(rlResults.filter((r) => r.status === "rejected").length, 6);
  });
});
