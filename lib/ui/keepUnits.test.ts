import assert from "node:assert/strict";
import test from "node:test";
import { keepUnits } from "./keepUnits";

test("keepUnits: ties a number to its unit only", () => {
  assert.equal(keepUnits("88 g to go, about 55 g."), "88\u00A0g to go, about 55\u00A0g.");
  assert.equal(keepUnits("2.8 L of water, 450 kcal"), "2.8\u00A0L of water, 450\u00A0kcal");
  assert.equal(keepUnits("3 good days"), "3 good days");
  assert.equal(keepUnits(""), "");
});
