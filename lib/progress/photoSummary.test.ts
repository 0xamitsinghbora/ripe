import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY_MS } from "@/shared/math";
import { formatRelativeDay, photoSummary } from "./photoSummary";

const now = new Date(2026, 11, 18, 9).getTime();

test("formatRelativeDay: days, weeks, then months", () => {
  const said = [0, 1, 5, 14, 60, 61, 95].map((d) => formatRelativeDay(now - d * DAY_MS, now));
  assert.deepEqual(said, ["today", "yesterday", "5 days ago", "2 weeks ago", "8 weeks ago", "2 months ago", "3 months ago"]);
});

test("photoSummary: how many and how long ago", () => {
  assert.equal(photoSummary([], now), "Add your first");
  assert.equal(photoSummary([now], now), "1 photo · last today");
  assert.equal(photoSummary([now - 14 * DAY_MS, now - 60 * DAY_MS], now), "2 photos · last 2 weeks ago");
});
