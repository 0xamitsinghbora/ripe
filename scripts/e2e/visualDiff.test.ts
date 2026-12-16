import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { PNG } from "pngjs";
import { classifyDiff, comparePngs, formatVisualDiffMarkdown } from "./visualDiff";

function solidPng(width: number, height: number, paint: (x: number, y: number) => [number, number, number]): Buffer {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const [r, g, b] = paint(x, y);
      png.data[i] = r;
      png.data[i + 1] = g;
      png.data[i + 2] = b;
      png.data[i + 3] = 255;
    }
  }
  return PNG.sync.write(png);
}

const white = solidPng(100, 100, () => [255, 255, 255]);

describe("comparePngs", () => {
  test("identical images do not differ", () => {
    const result = comparePngs(white, white);
    assert.equal(result.ratio, 0);
    assert.equal(classifyDiff(result), "same");
  });

  test("a changed block is measured and over the limit", () => {
    const withBlock = solidPng(100, 100, (x, y) => (x < 10 && y < 10 ? [0, 0, 0] : [255, 255, 255]));
    const result = comparePngs(white, withBlock);
    assert.equal(result.ratio, 0.01);
    assert.equal(classifyDiff(result), "changed");
    assert.ok(result.diffPng && result.diffPng.length > 0);
  });

  test("a different screen size is its own status", () => {
    const result = comparePngs(white, solidPng(100, 120, () => [255, 255, 255]));
    assert.equal(classifyDiff(result), "size-changed");
  });
});

describe("formatVisualDiffMarkdown", () => {
  test("lists changes and says when it is report-only", () => {
    const md = formatVisualDiffMarkdown(
      [
        { device: "android-standard-pixel7", screen: "10-tab-today", status: "changed", ratio: 0.0123, diffPath: "diffs/10-tab-today.png" },
        { device: "android-standard-pixel7", screen: "41-tab-profile", status: "same", ratio: 0 },
        { device: "android-standard-pixel7", screen: "50-add-product", status: "new" },
      ],
      false,
    );
    assert.match(md, /\*\*1\*\* changed, 1 without a baseline/);
    assert.match(md, /Report only/);
    assert.match(md, /\| android-standard-pixel7 \| 10-tab-today \| 1\.23% of pixels \|/);
  });
});
