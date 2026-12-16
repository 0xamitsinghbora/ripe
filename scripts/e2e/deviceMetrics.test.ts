import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { defaultMinTouchSize, parseWmDensity } from "./deviceMetrics";

describe("parseWmDensity", () => {
  test("converts physical density to a pixel ratio", () => {
    assert.equal(parseWmDensity("Physical density: 420\n"), 2.625);
  });

  test("prefers the override density when one is set", () => {
    assert.equal(parseWmDensity("Physical density: 560\nOverride density: 320\n"), 2);
  });

  test("returns null for unrecognised output", () => {
    assert.equal(parseWmDensity("error: no devices/emulators found"), null);
    assert.equal(parseWmDensity(""), null);
  });
});

describe("defaultMinTouchSize", () => {
  test("uses each platform's guideline", () => {
    assert.equal(defaultMinTouchSize("android"), 48);
    assert.equal(defaultMinTouchSize("ios"), 44);
  });
});
