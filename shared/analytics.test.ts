import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPersonProperties,
  normalizeScreenName,
  sanitizeEventProperties,
  sanitizeScreenParams,
} from "./analytics";

describe("shared/analytics", () => {
  it("strips undefined, NaN, and sensitive PII keys from event properties", () => {
    const result = sanitizeEventProperties({
      method: "photo",
      calories: 520,
      broken: Number.NaN,
      missing: undefined,
      email: "user@example.com",
      photoUri: "file:///tmp/meal.jpg",
      token: "secret-jwt",
      tags: ["lunch", undefined, "protein"],
    });

    assert.deepEqual(result, {
      method: "photo",
      calories: 520,
      tags: ["lunch", "protein"],
    });
  });

  it("clamps overly long strings in event properties", () => {
    const long = "a".repeat(350);
    const result = sanitizeEventProperties({ label: long });
    assert.equal(typeof result.label, "string");
    assert.equal((result.label as string).length, 200);
  });

  it("sanitizes screen params and normalizes route names", () => {
    assert.equal(normalizeScreenName("/"), "root");
    assert.equal(normalizeScreenName("/app/(tabs)/diet/"), "app/(tabs)/diet");

    const params = sanitizeScreenParams({
      mode: "craving",
      photoUri: "file:///secret/photo.jpg",
      code: "oauth-handoff-code",
      mealId: "123",
      feature: "batch_prep",
    });
    assert.deepEqual(params, {
      mode: "craving",
      feature: "batch_prep",
    });
  });

  it("builds non-PII person properties from profile and entitlement", () => {
    const props = buildPersonProperties({
      platform: "android",
      appVersion: "1.2.1",
      profile: {
        hasCompletedOnboarding: true,
        targets: { calories: 2100, protein: 150, carbs: 210, fat: 70 },
        data: {
          sex: "male",
          birthDate: Date.UTC(1995, 0, 1),
          height: 175,
          weight: 72,
          targetWeight: 68,
          weightChangeRate: 0.5,
          activityLevel: "moderately_active",
          goal: "lose",
          dietaryPreference: "vegetarian",
          measurementSystem: "metric",
          trainingFocus: "hypertrophy",
          country: "in",
        },
      },
      entitlement: {
        isPaid: true,
        plan: "healthos_pro_annual_14dtrial_v1",
        status: "trialing",
        source: "revenuecat",
      },
    });

    assert.deepEqual(props, {
      platform: "android",
      app_version: "1.2.1",
      onboarding_completed: true,
      goal: "lose",
      dietary_preference: "vegetarian",
      measurement_system: "metric",
      activity_level: "moderately_active",
      training_focus: "hypertrophy",
      country: "IN",
      is_paid: true,
      subscription_status: "trialing",
      plan: "healthos_pro_annual_14dtrial_v1",
      billing_source: "revenuecat",
    });
  });
});
