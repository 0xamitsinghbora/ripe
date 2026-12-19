import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPrepMinutes, prepStepTime } from "./prepTime";

test("formatPrepMinutes", () => {
  assert.equal(formatPrepMinutes(45), "45 min");
  assert.equal(formatPrepMinutes(60), "1 h");
  assert.equal(formatPrepMinutes(70), "1 h 10 min");
});

test("prepStepTime: start and length", () => {
  assert.equal(prepStepTime({ startMinute: 5, endMinute: 20 }), "0:05 · 15 min");
  assert.equal(prepStepTime({ startMinute: 65, endMinute: 65 }), "1:05");
});
