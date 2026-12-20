import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatInteger, formatMoneyWhole, formatNumber } from "./math";

describe("number formatting", () => {
  it("separates thousands the same way on every phone", () => {
    assert.equal(formatInteger(1849.6), "1,850");
    assert.equal(formatInteger(120000), "120,000");
    assert.equal(formatInteger(0), "0");
    assert.equal(formatNumber(1850.5), "1,850.5");
  });
  it("groups rupees in lakhs and other money in thousands", () => {
    assert.equal(formatMoneyWhole("₹", 120000), "₹1,20,000");
    assert.equal(formatMoneyWhole("¥", 120000), "¥120,000");
    assert.equal(formatMoneyWhole("CHF ", 1250.4), "CHF 1,250");
  });
});
