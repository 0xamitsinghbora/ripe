import assert from "node:assert/strict";
import { test } from "node:test";
import { nutrientStatus } from "./nutrientStatus";

test("nutrientStatus: getting enough", () => {
  assert.equal(nutrientStatus(30, 30, "enough").label, "Fine");
  assert.equal(nutrientStatus(27, 30, "enough").label, "Fine");
  assert.equal(nutrientStatus(21, 30, "enough").label, "A little low");
  assert.deepEqual(nutrientStatus(10, 30, "enough"), { label: "Low this week", needsAttention: true });
});

test("nutrientStatus: staying under a limit", () => {
  assert.equal(nutrientStatus(2, 5, "limit").label, "Fine");
  assert.equal(nutrientStatus(4.8, 5, "limit").label, "Close to limit");
  assert.equal(nutrientStatus(5, 5, "limit").label, "Close to limit");
  assert.deepEqual(nutrientStatus(6, 5, "limit"), { label: "Over the limit", needsAttention: true });
});

test("nutrientStatus: no target says nothing is wrong", () => {
  assert.equal(nutrientStatus(0, 0, "enough").label, "Fine");
  assert.equal(nutrientStatus(3, 0, "limit").label, "Fine");
});

test("nutrientStatus: low halfway through today isn't a warning, over a limit is", () => {
  assert.deepEqual(nutrientStatus(5, 30, "enough", "today"), { label: "Still to come", needsAttention: false });
  assert.equal(nutrientStatus(6, 5, "limit", "today").needsAttention, true);
});

test("nutrientStatus: one finished day doesn't speak for the week", () => {
  assert.deepEqual(nutrientStatus(10, 30, "enough", "day"), { label: "Low", needsAttention: true });
});
