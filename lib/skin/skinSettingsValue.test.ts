import assert from "node:assert/strict";
import { test } from "node:test";
import { skinSettingsValue } from "./skinSettingsValue";

void test("skinSettingsValue formats undefined, empty, 1-2, and 3+ concerns", () => {
  assert.equal(skinSettingsValue(undefined), "Not set");
  assert.equal(skinSettingsValue([]), "None");
  assert.equal(skinSettingsValue(["acne"]), "Breakouts");
  assert.equal(skinSettingsValue(["oily", "dry"]), "Oily skin, Dry skin");
  assert.equal(skinSettingsValue(["acne", "oily", "dry"]), "3 selected");
});
