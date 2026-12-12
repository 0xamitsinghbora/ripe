import assert from "node:assert/strict";
import { test } from "node:test";
import coverRect from "./coverRect";

void test("a box on a photo that fits the frame exactly scales straight across", () => {
  assert.deepEqual(coverRect([0, 0, 500, 500], { width: 1000, height: 1000 }, { width: 200, height: 200 }), {
    left: 0,
    top: 0,
    width: 100,
    height: 100,
  });
});

void test("a tall photo in a wide frame is cropped top and bottom, evenly", () => {
  // 3:4 photo filling a 400×300 frame: scaled to 400×533, 116.7 cropped off each end.
  const middle = coverRect([450, 450, 550, 550], { width: 300, height: 400 }, { width: 400, height: 300 });
  assert.ok(Math.abs(middle.left + middle.width / 2 - 200) < 0.01);
  assert.ok(Math.abs(middle.top + middle.height / 2 - 150) < 0.01);
  // The very top of the photo is cropped away.
  assert.equal(coverRect([0, 0, 100, 1000], { width: 300, height: 400 }, { width: 400, height: 300 }).height, 0);
});
