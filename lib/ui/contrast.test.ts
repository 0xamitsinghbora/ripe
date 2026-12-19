import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contrastRatio } from "./contrast";

describe("contrastRatio", () => {
  it("is 21 for black on white and 1 for the same colour", () => {
    assert.equal(Math.round(contrastRatio("#000000", "#FFFFFF")), 21);
    assert.equal(contrastRatio("#777777", "#777777"), 1);
  });

  it("does not depend on the order", () => {
    assert.equal(contrastRatio("#17171B", "#F6F6F3"), contrastRatio("#F6F6F3", "#17171B"));
  });

  it("reads RGB tuples", () => {
    assert.equal(contrastRatio([0, 0, 0], "#FFFFFF"), contrastRatio("#000000", "#FFFFFF"));
  });
});
