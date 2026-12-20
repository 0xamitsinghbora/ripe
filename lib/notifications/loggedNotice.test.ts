import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loggedNotice } from "./loggedNotice";

const target = { calories: 2100, protein: 110 };

describe("loggedNotice", () => {
  it("says what is left", () => {
    assert.deepEqual(loggedNotice("Lunch", { calories: 980, protein: 37 }, target), {
      title: "Lunch logged",
      body: "1,120 kcal left · 73 g protein to go",
    });
  });

  it("says over in plain numbers, and that protein is done", () => {
    assert.equal(loggedNotice("Dinner", { calories: 2310, protein: 120 }, target).body, "210 kcal over · Protein reached");
  });

  it("handles exactly on target", () => {
    assert.equal(loggedNotice("Dinner", target, target).body, "0 kcal left · Protein reached");
  });
});
