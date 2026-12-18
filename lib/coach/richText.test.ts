import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseBold } from "./richText";

describe("parseBold", () => {
  it("splits bold runs", () => {
    assert.deepEqual(parseBold("Add **2 eggs** to dinner."), [
      { text: "Add ", bold: false },
      { text: "2 eggs", bold: true },
      { text: " to dinner.", bold: false },
    ]);
  });

  it("leaves an unclosed marker as plain text", () => {
    assert.deepEqual(parseBold("Eat **more"), [{ text: "Eat **more", bold: false }]);
  });

  it("keeps empty markers as text and handles empty input", () => {
    assert.deepEqual(parseBold("a **** b"), [{ text: "a **** b", bold: false }]);
    assert.deepEqual(parseBold(""), []);
  });

  it("handles several bold runs", () => {
    assert.deepEqual(parseBold("**1**-**2**").map((r) => r.bold), [true, false, true]);
  });
});
