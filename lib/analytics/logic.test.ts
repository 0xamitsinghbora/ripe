import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { StorageLike } from "@/lib/storage/migrations";
import { createAnalyticsTracker, type PostHogClientLike } from "./logic";
import { writeAnalyticsOptOut } from "./mmkvStorage";

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string | number | boolean>();
  return {
    getString(key) {
      const val = map.get(key);
      return typeof val === "string" ? val : undefined;
    },
    getNumber(key) {
      const val = map.get(key);
      return typeof val === "number" ? val : undefined;
    },
    set(key, value) {
      map.set(key, value);
    },
    delete(key) {
      map.delete(key);
    },
  };
}

function createFakeClient() {
  const calls: { method: string; args: unknown[] }[] = [];
  const client: PostHogClientLike = {
    capture: (event, properties) => {
      calls.push({ method: "capture", args: [event, properties] });
    },
    screen: (name, properties) => {
      calls.push({ method: "screen", args: [name, properties] });
    },
    identify: (distinctId, properties) => {
      calls.push({ method: "identify", args: [distinctId, properties] });
    },
    reset: () => {
      calls.push({ method: "reset", args: [] });
    },
    captureException: (error, properties) => {
      calls.push({ method: "captureException", args: [error, properties] });
    },
    optOut: () => {
      calls.push({ method: "optOut", args: [] });
    },
    optIn: () => {
      calls.push({ method: "optIn", args: [] });
    },
    getDistinctId: () => "user-42",
    getSessionId: () => "sess-99",
    isFeatureEnabled: () => true,
    getFeatureFlag: () => "control",
  };
  return { client, calls };
}

describe("lib/analytics/logic", () => {
  it("suppresses tracking and correlation headers when opted out", () => {
    const store = createMemoryStorage();
    const { client, calls } = createFakeClient();
    const tracker = createAnalyticsTracker({ getClient: () => client, store });

    writeAnalyticsOptOut(store, true);
    assert.equal(tracker.isEnabled(), false);

    tracker.track("app_data_reset", {});
    tracker.trackScreen("/app/(tabs)");
    tracker.identifyUser("user-42");
    tracker.captureException(new Error("fail"));
    assert.deepEqual(tracker.getRequestCorrelationHeaders(), {});
    assert.equal(calls.length, 0);
  });

  it("emits first_food_log once and marks subsequent meals with is_first_meal=false", () => {
    const store = createMemoryStorage();
    writeAnalyticsOptOut(store, false);
    const { client, calls } = createFakeClient();
    const tracker = createAnalyticsTracker({ getClient: () => client, store });

    tracker.trackMealLogged({
      method: "photo",
      meal_type: "lunch",
      calories: 550,
      protein_g: 32,
      carbs_g: 60,
      fat_g: 18,
      item_count: 3,
    });
    tracker.trackMealLogged({
      method: "manual",
      meal_type: "snack",
      calories: 200,
      protein_g: 10,
      carbs_g: 20,
      fat_g: 8,
      item_count: 1,
    });

    assert.deepEqual(calls, [
      {
        method: "capture",
        args: [
          "meal_logged",
          {
            method: "photo",
            meal_type: "lunch",
            calories: 550,
            protein_g: 32,
            carbs_g: 60,
            fat_g: 18,
            item_count: 3,
            is_first_meal: true,
          },
        ],
      },
      {
        method: "capture",
        args: [
          "first_food_log",
          {
            method: "photo",
            meal_type: "lunch",
            calories: 550,
            protein_g: 32,
          },
        ],
      },
      {
        method: "capture",
        args: [
          "meal_logged",
          {
            method: "manual",
            meal_type: "snack",
            calories: 200,
            protein_g: 10,
            carbs_g: 20,
            fat_g: 8,
            item_count: 1,
            is_first_meal: false,
          },
        ],
      },
    ]);
  });

  it("deduplicates repeated identify calls with identical traits and resets cleanly", () => {
    const store = createMemoryStorage();
    writeAnalyticsOptOut(store, false);
    const { client, calls } = createFakeClient();
    const tracker = createAnalyticsTracker({ getClient: () => client, store });

    tracker.identifyUser("user-42", undefined, undefined, { platform: "android", region: "in" });
    tracker.identifyUser("user-42", undefined, undefined, { platform: "android", region: "IN" });
    assert.equal(calls.length, 1);

    tracker.resetUser();
    tracker.identifyUser("user-42", undefined, undefined, { platform: "android", region: "IN" });
    assert.equal(calls.length, 3);
    assert.equal(calls[1].method, "reset");
    assert.equal(calls[2].method, "identify");
  });

  it("returns correlation headers and sanitizes screen tracking", () => {
    const store = createMemoryStorage();
    writeAnalyticsOptOut(store, false);
    const { client, calls } = createFakeClient();
    const tracker = createAnalyticsTracker({ getClient: () => client, store });

    assert.deepEqual(tracker.getRequestCorrelationHeaders(), {
      "X-PostHog-Distinct-Id": "user-42",
      "X-PostHog-Session-Id": "sess-99",
    });

    tracker.trackScreen("/app/(add)/product/", {
      barcode: "8901234567890",
      photoUri: "file:///secret.jpg",
    });
    assert.deepEqual(calls, [
      {
        method: "screen",
        args: ["app/(add)/product", { barcode: "8901234567890" }],
      },
    ]);
  });
});
