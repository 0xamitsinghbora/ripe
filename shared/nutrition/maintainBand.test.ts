import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { maintainBand } from "./maintainBand";

describe("maintainBand", () => {
  it("is within 1 kg either side, edges included", () => {
    assert.deepEqual(maintainBand(68, 68.6), { status: "within", low: 67, high: 69, label: "67.0 to 69.0 kg" });
    assert.equal(maintainBand(68, 69).status, "within");
    assert.equal(maintainBand(68, 67).status, "within");
    assert.equal(maintainBand(68, 69.1).status, "above");
    assert.equal(maintainBand(68, 66.9).status, "below");
  });
});
