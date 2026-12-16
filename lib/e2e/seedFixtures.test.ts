import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { DEFAULT_SEED_TARGET, parseSeedFixtures, safeSeedTarget } from "./seedFixtures";

describe("parseSeedFixtures", () => {
  test("returns fixtures in a fixed order and adds onboarded when needed", () => {
    assert.deepEqual(parseSeedFixtures("meal-plan, meal"), ["onboarded", "meal", "meal-plan"]);
  });

  test("an empty value seeds nothing", () => {
    assert.deepEqual(parseSeedFixtures(""), []);
    assert.deepEqual(parseSeedFixtures(undefined), []);
  });

  test("rejects unknown names instead of seeding less", () => {
    assert.throws(() => parseSeedFixtures("onboarded,meals"), /meals/);
  });
});

describe("safeSeedTarget", () => {
  test("keeps in-app paths", () => {
    assert.equal(safeSeedTarget("/app/(home)/calories"), "/app/(home)/calories");
  });

  test("falls back for anything outside the app", () => {
    for (const bad of [undefined, "", "https://evil.example", "/onboarding", "//evil", "/app/../x"]) {
      assert.equal(safeSeedTarget(bad), DEFAULT_SEED_TARGET);
    }
  });
});
