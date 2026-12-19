import assert from "node:assert/strict";
import { test } from "node:test";
import { timeAgo } from "./timeAgo";

void test("time ago in the largest whole unit", () => {
  const now = 1_000_000_000;
  const minute = 60_000;
  assert.equal(timeAgo(now + 5, now), "just now");
  assert.equal(timeAgo(now - 59_000, now), "just now");
  assert.equal(timeAgo(now - minute, now), "1 minute ago");
  assert.equal(timeAgo(now - 4 * minute, now), "4 minutes ago");
  assert.equal(timeAgo(now - 90 * minute, now), "1 hour ago");
  assert.equal(timeAgo(now - 49 * 60 * minute, now), "2 days ago");
});
