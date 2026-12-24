import assert from "node:assert/strict";
import { test } from "node:test";
import { assessImagePixelsQuality } from "./photoQuality";

function makeSolid(width: number, height: number, r: number, g: number, b: number): Uint8Array {
  const buf = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    buf[idx] = r;
    buf[idx + 1] = g;
    buf[idx + 2] = b;
    buf[idx + 3] = 255;
  }
  return buf;
}

function makeCheckerboard(width: number, height: number, low: number, high: number): Uint8Array {
  const buf = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = (x + y) % 2 === 0 ? low : high;
      const idx = (y * width + x) * 4;
      buf[idx] = v;
      buf[idx + 1] = v;
      buf[idx + 2] = v;
      buf[idx + 3] = 255;
    }
  }
  return buf;
}

void test("assessImagePixelsQuality flags dark frame", () => {
  const res = assessImagePixelsQuality(makeCheckerboard(16, 16, 10, 30), 16, 16);
  assert.equal(res.status, "dark");
  assert.ok(res.hint?.toLowerCase().includes("dark"));
});

void test("assessImagePixelsQuality flags overexposed frame", () => {
  const res = assessImagePixelsQuality(makeCheckerboard(16, 16, 238, 252), 16, 16);
  assert.equal(res.status, "overexposed");
  assert.ok(res.hint?.toLowerCase().includes("bright"));
});

void test("assessImagePixelsQuality flags blurry/flat well-lit frame", () => {
  const res = assessImagePixelsQuality(makeSolid(16, 16, 140, 140, 140), 16, 16);
  assert.equal(res.status, "blurry");
  assert.equal(res.sharpness, 0);
  assert.ok(res.hint?.toLowerCase().includes("soft"));
});

void test("assessImagePixelsQuality passes well-lit sharp frame", () => {
  const res = assessImagePixelsQuality(makeCheckerboard(16, 16, 110, 160), 16, 16);
  assert.equal(res.status, "ok");
  assert.equal(res.hint, undefined);
  assert.ok(res.sharpness > 1000);
});

void test("assessImagePixelsQuality safely passes malformed or tiny buffers", () => {
  assert.equal(assessImagePixelsQuality(new Uint8Array(4), 16, 16).status, "ok");
  assert.equal(assessImagePixelsQuality(makeSolid(2, 2, 0, 0, 0), 2, 2).status, "ok");
});
