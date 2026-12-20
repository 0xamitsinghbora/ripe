import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { e2eProfileData } from "@/lib/e2e/seedFixtures";
import { needsHealthConsent } from "./healthConsent";

const { healthConsentAt: _agreed, ...data } = e2eProfileData(Date.now());

describe("needsHealthConsent", () => {
  it("asks someone who set up Ripe before onboarding asked", () => {
    assert.equal(needsHealthConsent({ hasCompletedOnboarding: true, data }, "/app"), true);
  });
  it("doesn't ask twice", () => {
    assert.equal(needsHealthConsent({ hasCompletedOnboarding: true, data: { ...data, healthConsentAt: 1 } }, "/app"), false);
  });
  it("leaves new people to onboarding", () => {
    assert.equal(needsHealthConsent({ hasCompletedOnboarding: false }, "/app"), false);
    assert.equal(needsHealthConsent({ hasCompletedOnboarding: true }, "/app"), false);
  });
  it("stays out of the way of deleting everything", () => {
    for (const path of ["/app/account", "/app/delete-account"]) {
      assert.equal(needsHealthConsent({ hasCompletedOnboarding: true, data }, path), false);
    }
  });
});
