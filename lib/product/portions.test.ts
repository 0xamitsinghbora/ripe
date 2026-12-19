import assert from "node:assert/strict";
import { test } from "node:test";
import { portionChoices, spacedBarcode } from "./portions";

test("portionChoices: the pack's size comes first", () => {
  assert.deepEqual(
    portionChoices(200, "ml").map((c) => c.label),
    ["200 ml", "100 ml", "Custom"],
  );
});

test("portionChoices: no size, or exactly 100, offers 100 once", () => {
  for (const size of [0, 100]) {
    assert.deepEqual(
      portionChoices(size, "g").map((c) => c.label),
      ["100 g", "Custom"],
    );
  }
});

test("spacedBarcode: groups of four", () => {
  assert.equal(spacedBarcode("890123456789"), "8901 2345 6789");
  assert.equal(spacedBarcode("8901234567890"), "8901 2345 6789 0");
  assert.equal(spacedBarcode(""), "");
});
