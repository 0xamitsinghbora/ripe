import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createServerAnalytics,
  type PostHogNodeClientLike,
} from "../src/services/analytics";
import { createServerSentry } from "../src/services/sentry";

describe("server/src/services/analytics", () => {
  it("returns a safe no-op instance when apiKey is missing or disabled", async () => {
    const unconfigured = createServerAnalytics({});
    assert.equal(unconfigured.enabled, false);
    unconfigured.capture("user-1", "account_deleted", { source: "server" });
    unconfigured.identify("user-1", { country: "IN" });
    unconfigured.captureException(new Error("boom"), "user-1");
    assert.equal(await unconfigured.isFeatureEnabled("flag", "user-1", true), true);
    assert.equal(await unconfigured.getFeatureFlag("flag", "user-1"), undefined);
    await unconfigured.flush();
    await unconfigured.shutdown();

    const disabled = createServerAnalytics({ apiKey: "phc_test", disabled: true });
    assert.equal(disabled.enabled, false);
  });

  it("forwards sanitized capture, identify, exception, and flag calls to the client", async () => {
    const captured: unknown[] = [];
    const identified: unknown[] = [];
    const exceptions: unknown[] = [];
    let flushed = false;
    let shutDown = false;

    const fakeClient: PostHogNodeClientLike = {
      capture: (msg) => {
        captured.push(msg);
      },
      identify: (msg) => {
        identified.push(msg);
      },
      captureException: (error, options) => {
        exceptions.push({ error, options });
      },
      isFeatureEnabled: (key, distinctId) =>
        Promise.resolve(key === "pro-paywall-v2" && distinctId === "user-1"),
      getFeatureFlag: (key) =>
        Promise.resolve(key === "paywall-copy" ? "variant-b" : undefined),
      flush: () => {
        flushed = true;
        return Promise.resolve();
      },
      shutdown: () => {
        shutDown = true;
        return Promise.resolve();
      },
    };

    const analytics = createServerAnalytics({ client: fakeClient, hasConsent: () => true });
    assert.equal(analytics.enabled, true);

    analytics.capture("user-1", "trial_started", {
      source: "revenuecat",
      product_id: "healthos_pro_annual_14dtrial_v1",
    });
    assert.deepEqual(captured, [
      {
        distinctId: "user-1",
        event: "trial_started",
        properties: {
          source: "revenuecat",
          product_id: "healthos_pro_annual_14dtrial_v1",
        },
      },
    ]);

    analytics.identify("user-1", {
      country: "IN",
      email: "should-be-stripped@example.com",
      is_paid: true,
    });
    assert.deepEqual(identified, [
      {
        distinctId: "user-1",
        properties: {
          country: "IN",
          is_paid: true,
        },
      },
    ]);

    const err = new Error("upstream failed");
    analytics.captureException(err, "user-1", {
      path: "/v1/coach/ask",
      token: "strip-me",
    });
    assert.equal(exceptions.length, 1);
    assert.deepEqual(exceptions[0], {
      error: err,
      options: {
        distinctId: "user-1",
        properties: {
          path: "/v1/coach/ask",
        },
      },
    });

    assert.equal(await analytics.isFeatureEnabled("pro-paywall-v2", "user-1"), true);
    assert.equal(await analytics.isFeatureEnabled("other", "user-1", false), false);
    assert.equal(await analytics.getFeatureFlag("paywall-copy", "user-1"), "variant-b");

    await analytics.flush();
    await analytics.shutdown();
    assert.equal(flushed, true);
    assert.equal(shutDown, true);
  });

  it("links nothing to a person who doesn't share their usage", () => {
    const captured: { distinctId: string }[] = [];
    const identified: unknown[] = [];
    const exceptions: unknown[] = [];
    let shares = false;
    const analytics = createServerAnalytics({
      client: {
        capture: (msg) => captured.push(msg),
        identify: (msg) => identified.push(msg),
        captureException: (_error, options) => exceptions.push(options?.distinctId),
      },
      hasConsent: () => shares,
    });
    analytics.capture("user-1", "account_deleted", { source: "server" });
    analytics.identify("user-1", { country: "IN" });
    analytics.captureException(new Error("x"), "user-1");
    assert.deepEqual(captured.map((m) => m.distinctId), ["server"]);
    assert.equal(identified.length, 0);
    assert.deepEqual(exceptions, ["server"]);

    shares = true;
    analytics.capture("user-1", "account_deleted", { source: "server" });
    assert.equal(captured[1]?.distinctId, "user-1");
  });

  it("swallows client errors so analytics never crashes request handlers", async () => {
    const brokenClient: PostHogNodeClientLike = {
      capture: () => {
        throw new Error("network down");
      },
      identify: () => {
        throw new Error("network down");
      },
      captureException: () => {
        throw new Error("network down");
      },
      isFeatureEnabled: () => Promise.reject(new Error("timeout")),
      getFeatureFlag: () => Promise.reject(new Error("timeout")),
    };

    const analytics = createServerAnalytics({ client: brokenClient, hasConsent: () => true });
    analytics.capture("user-1", "account_deleted", { source: "server" });
    analytics.identify("user-1", { country: "US" });
    analytics.captureException(new Error("x"), "user-1");
    assert.equal(await analytics.isFeatureEnabled("flag", "user-1", true), true);
    assert.equal(await analytics.getFeatureFlag("flag", "user-1"), undefined);
  });

  it("createServerSentry returns a safe no-op instance when unconfigured or disabled", async () => {
    const unconfigured = createServerSentry({});
    assert.equal(unconfigured.enabled, false);
    unconfigured.captureException(new Error("boom"), { userId: "u1" });
    await unconfigured.close();

    const disabled = createServerSentry({ dsn: "https://public@example.ingest.sentry.io/1", disabled: true });
    assert.equal(disabled.enabled, false);
  });
});
