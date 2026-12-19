import assert from "node:assert/strict";
import { test } from "node:test";
import { greetingFor } from "./greeting";

const at = (hour: number, minute = 0) => greetingFor(new Date(2026, 11, 1, hour, minute));

test("greetingFor: changes at noon and at 5 PM", () => {
  assert.equal(at(0), "Good morning");
  assert.equal(at(11, 59), "Good morning");
  assert.equal(at(12), "Good afternoon");
  assert.equal(at(16, 59), "Good afternoon");
  assert.equal(at(17), "Good evening");
  assert.equal(at(23), "Good evening");
});
