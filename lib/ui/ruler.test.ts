import assert from "node:assert/strict";
import { test } from "node:test";
import { RULER_LABEL_HALF, RULER_STEP, rulerLabelOpacity } from "./ruler";

test("hides 7 ft label at male default 5 ft 5 in on 392dp screen", () => {
  const min = 48; // 4 ft
  const value = 65; // 5 ft 5 in
  const scrollX = (value - min) * RULER_STEP;
  const width = 392; // ~1080px / 2.75

  const sevenFt = rulerLabelOpacity((84 - min) * RULER_STEP, scrollX, width);
  const sixFt = rulerLabelOpacity((72 - min) * RULER_STEP, scrollX, width);
  const fiveFt = rulerLabelOpacity((60 - min) * RULER_STEP, scrollX, width);
  const fourFt = rulerLabelOpacity((48 - min) * RULER_STEP, scrollX, width);

  assert.equal(sevenFt, 0);
  assert.equal(sixFt, 1);
  assert.equal(fiveFt, 1);
  assert.equal(fourFt, 0);
});

test("shows 4 ft, 5 ft, and 6 ft fully at female default 5 ft 0 in on 392dp screen", () => {
  const min = 48;
  const value = 60;
  const scrollX = (value - min) * RULER_STEP;
  const width = 392;

  assert.equal(rulerLabelOpacity((48 - min) * RULER_STEP, scrollX, width), 1);
  assert.equal(rulerLabelOpacity((60 - min) * RULER_STEP, scrollX, width), 1);
  assert.equal(rulerLabelOpacity((72 - min) * RULER_STEP, scrollX, width), 1);
  assert.equal(rulerLabelOpacity((84 - min) * RULER_STEP, scrollX, width), 0);
});

test("fades smoothly between edge and safe margin", () => {
  const width = 300;
  const scrollX = 0;
  // Center at exactly 30 (left edge of label box touches 0) -> opacity 0
  const atBoundary = rulerLabelOpacity(RULER_LABEL_HALF - width / 2, scrollX, width);
  // Center at 36 (halfway through 12dp fade) -> opacity 0.5
  const midway = rulerLabelOpacity(RULER_LABEL_HALF + 6 - width / 2, scrollX, width);
  // Center at 42 -> opacity 1
  const safe = rulerLabelOpacity(RULER_LABEL_HALF + 12 - width / 2, scrollX, width);

  assert.equal(atBoundary, 0);
  assert.equal(midway, 0.5);
  assert.equal(safe, 1);
});

test("returns 0 before layout width is measured", () => {
  assert.equal(rulerLabelOpacity(0, 0, 0), 0);
});
