import assert from "node:assert/strict";
import { test } from "node:test";
import { ringSvg } from "./ringSvg";

const ring = (share: number) => ringSvg({ size: 44, width: 4, share, track: "#eee", fill: "#111" });

test("ringSvg: an arc clockwise from the top", () => {
  assert.match(ring(0.25), /M 22\.00 2\.00 A 20 20 0 0 1 42\.00 22\.00/);
  assert.match(ring(0.75), /A 20 20 0 1 1 2\.00 22\.00/);
});

test("ringSvg: empty shows only the track, full a whole circle", () => {
  assert.doesNotMatch(ring(0), /#111/);
  assert.match(ring(1), /<circle[^>]*#111/);
});
