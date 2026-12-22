import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import {
  classifyGeminiError,
  maskApiKey,
  parseApiKeys,
  parseRetryAfterMs,
  runMultiKeyBatch,
} from "../src/ai/multiKeyBatcher";

function httpError(status: number, message: string, retryAfter?: string): Error & { status: number; headers?: Headers } {
  const err = new Error(message) as Error & { status: number; headers?: Headers };
  err.status = status;
  if (retryAfter !== undefined) {
    err.headers = new Headers({ "retry-after": retryAfter });
  }
  return err;
}

function makeFakeClock() {
  let time = 1_000;
  return {
    now: () => time,
    sleep: (ms: number) => {
      if (ms > 0) time += ms;
      return Promise.resolve();
    },
    random: () => 0.5, // neutral jitter (1.0x)
  };
}

describe("parseApiKeys", () => {
  test("merges CLI, file, GEMINI_API_KEYS, GEMINI_API_KEY_*, and GEMINI_API_KEY in order with dedupe", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "ripe-keys-"));
    const keysFile = path.join(dir, "keys.txt");
    writeFileSync(
      keysFile,
      [
        "# primary keys",
        "key-file-1",
        '"key-file-2"  # inline comment',
        "",
        "key-cli-1, key-file-3",
      ].join("\n"),
    );

    try {
      const keys = parseApiKeys({
        cliKeys: "key-cli-1, key-cli-2",
        keysFile,
        env: {
          GEMINI_API_KEYS: "key-list-1; key-list-2\nkey-file-1",
          GEMINI_API_KEY_10: "key-num-10",
          GEMINI_API_KEY_2: "key-num-2",
          GEMINI_API_KEY_1: "key-num-1",
          GEMINI_API_KEY: "key-single",
        },
      });
      assert.deepEqual(keys, [
        "key-cli-1",
        "key-cli-2",
        "key-file-1",
        "key-file-2",
        "key-file-3",
        "key-list-1",
        "key-list-2",
        "key-num-1",
        "key-num-2",
        "key-num-10",
        "key-single",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("maskApiKey", () => {
  test("masks full keys and handles short keys", () => {
    assert.equal(maskApiKey("AIzaSySecret1234", 0), "key#1 (…1234)");
    assert.equal(maskApiKey("abc", 2), "key#3 (…****)");
  });
});

describe("classifyGeminiError", () => {
  test("classifies auth, daily quota, rate limit, transient, and fatal errors", () => {
    assert.equal(classifyGeminiError(httpError(401, "API key not valid")).kind, "auth");
    assert.equal(classifyGeminiError(httpError(403, "PERMISSION_DENIED")).kind, "auth");

    const daily = classifyGeminiError(
      httpError(429, "RESOURCE_EXHAUSTED: GenerateRequestsPerDayPerProjectPerModel-FreeTier"),
    );
    assert.equal(daily.kind, "quota_daily");

    const minute = classifyGeminiError(
      httpError(429, 'RESOURCE_EXHAUSTED: quota exceeded. {"retryDelay":"12s"}'),
    );
    assert.equal(minute.kind, "rate_limit");
    assert.equal(minute.retryAfterMs, 12_000);

    const header = classifyGeminiError(httpError(429, "Too many requests", "7"));
    assert.equal(header.kind, "rate_limit");
    assert.equal(header.retryAfterMs, 7_000);

    assert.equal(classifyGeminiError(httpError(503, "Service unavailable")).kind, "transient");
    assert.equal(classifyGeminiError(new Error("fetch failed: ECONNRESET")).kind, "transient");
    assert.equal(classifyGeminiError(httpError(400, "Invalid argument")).kind, "fatal");
  });

  test("parses human retry hints", () => {
    assert.equal(parseRetryAfterMs(null, "Please retry in 2.5s"), 2500);
    assert.equal(parseRetryAfterMs(null, "Please retry in 500ms"), 500);
    assert.equal(parseRetryAfterMs(null, "Please retry in 1m"), 60_000);
    assert.equal(parseRetryAfterMs(null, "no hint here"), undefined);
  });
});

describe("runMultiKeyBatch", () => {
  test("rejects when no keys are supplied", async () => {
    await assert.rejects(
      () => runMultiKeyBatch({ items: [1], keys: [], execute: (x) => Promise.resolve(x) }),
      /at least one Gemini API key/i,
    );
  });

  test("handles empty item list cleanly", async () => {
    const summary = await runMultiKeyBatch({
      items: [],
      keys: ["k1", "k2"],
      execute: (x) => Promise.resolve(x),
    });
    assert.equal(summary.total, 0);
    assert.equal(summary.succeeded, 0);
    assert.equal(summary.failed, 0);
    assert.equal(summary.unprocessed, 0);
    assert.equal(summary.stoppedOnQuota, false);
    assert.equal(summary.allKeysInvalid, false);
  });

  test("spreads work across multiple keys and respects concurrencyPerKey", async () => {
    const clock = makeFakeClock();
    const seenByKey = new Map<number, number>();
    let currentInFlight = 0;
    let maxInFlight = 0;
    const perKeyInFlight = [0, 0, 0];
    let maxPerKey = 0;

    const summary = await runMultiKeyBatch({
      items: Array.from({ length: 12 }, (_, i) => i),
      keys: ["k1-aaaa", "k2-bbbb", "k3-cccc"],
      concurrencyPerKey: 2,
      ...clock,
      execute: async (item, { keyIndex }) => {
        currentInFlight++;
        perKeyInFlight[keyIndex]++;
        maxInFlight = Math.max(maxInFlight, currentInFlight);
        maxPerKey = Math.max(maxPerKey, perKeyInFlight[keyIndex]);
        await new Promise((r) => setImmediate(r));
        currentInFlight--;
        perKeyInFlight[keyIndex]--;
        seenByKey.set(keyIndex, (seenByKey.get(keyIndex) ?? 0) + 1);
        return item * 2;
      },
    });

    assert.equal(summary.succeeded, 12);
    assert.equal(summary.failed, 0);
    assert.equal(summary.unprocessed, 0);
    assert.equal(maxPerKey <= 2, true);
    assert.equal(maxInFlight > 1, true);
    assert.equal(seenByKey.size, 3, "all three keys should receive work");
  });

  test("disables invalid and daily-exhausted keys and finishes items on healthy keys", async () => {
    const clock = makeFakeClock();
    const results: number[] = [];

    const summary = await runMultiKeyBatch({
      items: [1, 2, 3, 4, 5, 6],
      keys: ["bad-key-1111", "daily-key-2222", "good-key-3333"],
      concurrencyPerKey: 1,
      ...clock,
      execute: (item, { keyIndex }) => {
        if (keyIndex === 0) return Promise.reject(httpError(403, "API_KEY_INVALID"));
        if (keyIndex === 1) return Promise.reject(httpError(429, "RESOURCE_EXHAUSTED PerDay quota"));
        return Promise.resolve(item);
      },
      onSuccess: (_item, res) => {
        results.push(res);
      },
    });

    assert.equal(summary.succeeded, 6);
    assert.equal(summary.failed, 0);
    assert.equal(summary.unprocessed, 0);
    assert.deepEqual(results.sort((a, b) => a - b), [1, 2, 3, 4, 5, 6]);
    assert.equal(summary.keys[0].state, "invalid");
    assert.equal(summary.keys[1].state, "exhausted");
    assert.equal(summary.keys[2].state, "active");
    assert.equal(summary.keys[2].succeeded, 6);
  });

  test("cools down rate-limited keys and requeues work onto healthy keys", async () => {
    const clock = makeFakeClock();
    const cooldowns: string[] = [];
    let key0Calls = 0;

    const summary = await runMultiKeyBatch({
      items: [1, 2, 3, 4],
      keys: ["flaky-1111", "steady-2222"],
      concurrencyPerKey: 1,
      baseCooldownMs: 5_000,
      ...clock,
      execute: (item, { keyIndex }) => {
        if (keyIndex === 0 && key0Calls++ === 0) {
          return Promise.reject(httpError(429, 'RESOURCE_EXHAUSTED {"retryDelay":"5s"}'));
        }
        return Promise.resolve(item);
      },
      onKeyCooldown: ({ keyLabel, cooldownMs }) => {
        cooldowns.push(`${keyLabel}:${cooldownMs}`);
      },
    });

    assert.equal(summary.succeeded, 4);
    assert.equal(summary.failed, 0);
    assert.equal(cooldowns.length, 1);
    assert.equal(cooldowns[0], "key#1 (…1111):5000");
    assert.equal(summary.keys[0].rateLimits, 1);
  });

  test("marks key exhausted after consecutive rate limits and stops cleanly when all keys run out", async () => {
    const clock = makeFakeClock();

    const summary = await runMultiKeyBatch({
      items: [1, 2, 3],
      keys: ["only-1111"],
      concurrencyPerKey: 1,
      maxConsecutiveRateLimits: 2,
      baseCooldownMs: 1_000,
      ...clock,
      execute: () => Promise.reject(httpError(429, "RESOURCE_EXHAUSTED minute limit")),
    });

    assert.equal(summary.succeeded, 0);
    assert.equal(summary.failed, 0);
    assert.equal(summary.unprocessed, 3);
    assert.equal(summary.stoppedOnQuota, true);
    assert.equal(summary.allKeysInvalid, false);
    assert.equal(summary.keys[0].state, "exhausted");
    assert.equal(summary.keys[0].rateLimits, 2);
  });

  test("retries transient errors up to maxRetriesPerItem then reports failure", async () => {
    const clock = makeFakeClock();
    const failedItems: { item: string; attempts: number }[] = [];
    let flakyAttempts = 0;

    const summary = await runMultiKeyBatch({
      items: ["flaky-then-ok", "always-503"],
      keys: ["k1-1111"],
      concurrencyPerKey: 1,
      maxRetriesPerItem: 2,
      ...clock,
      execute: (item) => {
        if (item === "flaky-then-ok" && flakyAttempts++ < 1) {
          return Promise.reject(httpError(503, "temporary overload"));
        }
        if (item === "always-503") {
          return Promise.reject(httpError(503, "down"));
        }
        return Promise.resolve(item);
      },
      onItemFailed: (item, _err, { attempts }) => {
        failedItems.push({ item, attempts });
      },
    });

    assert.equal(summary.succeeded, 1);
    assert.equal(summary.failed, 1);
    assert.equal(summary.unprocessed, 0);
    assert.deepEqual(failedItems, [{ item: "always-503", attempts: 3 }]);
    assert.equal(summary.keys[0].transientErrors, 4);
  });

  test("reports allKeysInvalid when every key fails authentication", async () => {
    const clock = makeFakeClock();
    const summary = await runMultiKeyBatch({
      items: [1, 2],
      keys: ["bad-1111", "bad-2222"],
      ...clock,
      execute: () => Promise.reject(httpError(401, "API key expired")),
    });

    assert.equal(summary.succeeded, 0);
    assert.equal(summary.unprocessed, 2);
    assert.equal(summary.allKeysInvalid, true);
    assert.equal(summary.stoppedOnQuota, false);
  });

  test("respects minIntervalMsPerKey pacing", async () => {
    const clock = makeFakeClock();
    const startTimes: number[] = [];

    const summary = await runMultiKeyBatch({
      items: [1, 2, 3],
      keys: ["paced-1111"],
      concurrencyPerKey: 2,
      minIntervalMsPerKey: 4_000,
      ...clock,
      execute: (item) => {
        startTimes.push(clock.now());
        return Promise.resolve(item);
      },
    });

    assert.equal(summary.succeeded, 3);
    assert.deepEqual(startTimes, [1_000, 5_000, 9_000]);
  });

  test("stops cleanly on AbortSignal without losing unprocessed count", async () => {
    const clock = makeFakeClock();
    const ac = new AbortController();

    const summary = await runMultiKeyBatch({
      items: [1, 2, 3, 4],
      keys: ["k1-1111"],
      concurrencyPerKey: 1,
      signal: ac.signal,
      ...clock,
      execute: (item) => {
        if (item === 2) ac.abort();
        return Promise.resolve(item);
      },
    });

    assert.equal(summary.aborted, true);
    assert.equal(summary.succeeded, 2);
    assert.equal(summary.unprocessed, 2);
  });

  test("does not swallow or misclassify errors thrown inside onSuccess", async () => {
    const clock = makeFakeClock();
    await assert.rejects(
      () =>
        runMultiKeyBatch({
          items: [1],
          keys: ["k1-1111"],
          ...clock,
          execute: (item) => Promise.resolve(item),
          onSuccess: () => {
            throw new Error("disk full");
          },
        }),
      /disk full/,
    );
  });
});
