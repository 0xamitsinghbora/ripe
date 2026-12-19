import assert from "node:assert/strict";
import { it } from "node:test";
import { loggedMessage } from "./loggedMessage";

it("loggedMessage says what's left, over or on target, and copes without a target", () => {
  assert.equal(loggedMessage("Dinner", 1730, 2100), "Dinner logged · 370 kcal left");
  assert.equal(loggedMessage("Dinner", 3400.4, 2100), "Dinner logged · 1,300 kcal over");
  assert.equal(loggedMessage("Lunch", 2100.2, 2100), "Lunch logged · right on target");
  assert.equal(loggedMessage("Lunch", 500, 0), "Lunch logged");
});
