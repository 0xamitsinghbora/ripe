import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ApiError } from "../src/http";
import { createSharedRateLimiter } from "../src/rateLimit";
import { checkGlobalDailyAiBudget, quotaDayKey } from "../src/services/entitlements";
import type { ValkeyClient } from "../src/services/valkey";

function makeAtomicCounterValkey(): ValkeyClient {
  const counts = new Map<string, number>();
  return {
    status: "ready",
    incr: async (key: string) => {
      await Promise.resolve();
      const next = (counts.get(key) ?? 0) + 1;
      counts.set(key, next);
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
  } as unknown as ValkeyClient;
}

describe("quotaDayKey timezone midnight rollover & DST boundaries", () => {
  test("rolls over at IST midnight (18:30 UTC), not UTC midnight", () => {
    // 18:29:59 UTC = 23:59:59 IST on Dec 25
    assert.equal(quotaDayKey("IN", new Date("2026-12-25T18:29:59.000Z")), "2026-12-25");
    // 18:30:00 UTC = 00:00:00 IST on Dec 26
    assert.equal(quotaDayKey("IN", new Date("2026-12-25T18:30:00.000Z")), "2026-12-26");
    // Lowercase and whitespace region codes normalize safely.
    assert.equal(quotaDayKey(" in ", new Date("2026-12-25T18:30:00.000Z")), "2026-12-26");
  });

  test("handles South Asian half-hour and quarter-hour offsets (LK, PK, BD, NP)", () => {
    // Nepal (UTC+05:45): 18:14:59 UTC is still Dec 25; 18:15:00 UTC is Dec 26.
    assert.equal(quotaDayKey("NP", new Date("2026-12-25T18:14:59.000Z")), "2026-12-25");
    assert.equal(quotaDayKey("NP", new Date("2026-12-25T18:15:00.000Z")), "2026-12-26");

    // Bangladesh (UTC+06:00): 17:59:59 UTC is Dec 25; 18:00:00 UTC is Dec 26.
    assert.equal(quotaDayKey("BD", new Date("2026-12-25T17:59:59.000Z")), "2026-12-25");
    assert.equal(quotaDayKey("BD", new Date("2026-12-25T18:00:00.000Z")), "2026-12-26");

    // Pakistan (UTC+05:00): 18:59:59 UTC is Dec 25; 19:00:00 UTC is Dec 26.
    assert.equal(quotaDayKey("PK", new Date("2026-12-25T18:59:59.000Z")), "2026-12-25");
    assert.equal(quotaDayKey("PK", new Date("2026-12-25T19:00:00.000Z")), "2026-12-26");

    // Sri Lanka matches IST (UTC+05:30).
    assert.equal(quotaDayKey("LK", new Date("2026-12-25T18:29:59.000Z")), "2026-12-25");
    assert.equal(quotaDayKey("LK", new Date("2026-12-25T18:30:00.000Z")), "2026-12-26");
  });

  test("handles year boundary and leap-day rollover cleanly in IST", () => {
    // 2026-12-31 18:30 UTC -> 2027-01-01 00:00 IST
    assert.equal(quotaDayKey("IN", new Date("2026-12-31T18:29:59.999Z")), "2026-12-31");
    assert.equal(quotaDayKey("IN", new Date("2026-12-31T18:30:00.000Z")), "2027-01-01");

    // Leap year 2028-02-28 -> 2028-02-29 -> 2028-03-01 in IST
    assert.equal(quotaDayKey("IN", new Date("2028-02-28T18:30:00.000Z")), "2028-02-29");
    assert.equal(quotaDayKey("IN", new Date("2028-02-29T18:29:59.000Z")), "2028-02-29");
    assert.equal(quotaDayKey("IN", new Date("2028-02-29T18:30:00.000Z")), "2028-03-01");
  });

  test("keeps DST-observing regions (US/UK/EU/AU) monotonic on UTC midnight without double-reset or 23h jump", () => {
    // US spring-forward (2026-03-08) and fall-back (2026-11-01): quotaDayKey uses UTC, never shifting twice.
    assert.equal(quotaDayKey("US", new Date("2026-03-08T06:59:59.000Z")), "2026-03-08");
    assert.equal(quotaDayKey("US", new Date("2026-03-08T07:00:00.000Z")), "2026-03-08");
    assert.equal(quotaDayKey("US", new Date("2026-03-08T23:59:59.000Z")), "2026-03-08");
    assert.equal(quotaDayKey("US", new Date("2026-03-09T00:00:00.000Z")), "2026-03-09");

    assert.equal(quotaDayKey("US", new Date("2026-11-01T05:30:00.000Z")), "2026-11-01");
    assert.equal(quotaDayKey("US", new Date("2026-11-01T06:30:00.000Z")), "2026-11-01");
    assert.equal(quotaDayKey("GB", new Date("2026-10-25T00:59:59.000Z")), "2026-10-25");
    assert.equal(quotaDayKey("AU", new Date("2026-04-04T23:59:59.000Z")), "2026-04-04");
    assert.equal(quotaDayKey("AU", new Date("2026-04-05T00:00:00.000Z")), "2026-04-05");
  });

  test("global daily budget and Valkey rate limiter do not allow concurrent overshoot", async () => {
    const valkey = makeAtomicCounterValkey();
    const now = new Date("2026-12-25T18:30:00.000Z");

    const budgetCalls = await Promise.allSettled(
      Array.from({ length: 15 }, () => checkGlobalDailyAiBudget({ valkey, limit: 5, now })),
    );
    assert.equal(budgetCalls.filter((r) => r.status === "fulfilled").length, 5);
    const rejectedBudget = budgetCalls.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    assert.equal(rejectedBudget.length, 10);
    for (const r of rejectedBudget) {
      assert.ok(r.reason instanceof ApiError);
      assert.equal(r.reason.code, "ai_unavailable");
    }

    const limiter = createSharedRateLimiter({ limit: 3, windowMs: 60_000, prefix: "tz", valkey });
    const rlCalls = await Promise.allSettled(Array.from({ length: 8 }, () => limiter("ip:127.0.0.1")));
    assert.equal(rlCalls.filter((r) => r.status === "fulfilled").length, 3);
    assert.equal(rlCalls.filter((r) => r.status === "rejected").length, 5);
  });
});
