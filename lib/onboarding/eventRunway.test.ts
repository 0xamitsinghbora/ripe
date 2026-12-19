import assert from "node:assert/strict";
import { test } from "node:test";
import { eventRunway } from "./eventRunway";

const now = new Date(2026, 11, 19).getTime();

void test("twelve weeks is about 6 kg", () => {
  assert.deepEqual(eventRunway(new Date(2027, 2, 13).getTime(), now), { weeks: 12, safeKg: 6 });
});

void test("the safe loss rounds down", () => {
  assert.deepEqual(eventRunway(new Date(2027, 0, 9).getTime(), now), { weeks: 3, safeKg: 1 });
});

void test("tomorrow and past dates promise nothing", () => {
  assert.deepEqual(eventRunway(new Date(2026, 11, 20).getTime(), now), { weeks: 0, safeKg: 0 });
  assert.deepEqual(eventRunway(new Date(2026, 5, 1).getTime(), now), { weeks: 0, safeKg: 0 });
});
