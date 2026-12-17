import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { computePhotoPerceptualHash } from "../src/services/perceptualHash";

/** Builds a minimal valid baseline JPEG (`SOF0`) with known block DC brightnesses. */
function makeSyntheticBaselineJpeg(blockDcs: number[], width = 72, height = 64): Uint8Array {
  const bytes: number[] = [];
  const pushU16 = (v: number) => bytes.push((v >>> 8) & 0xff, v & 0xff);
  bytes.push(0xff, 0xd8); // SOI
  // SOF0: 1 component (grayscale Y, 1x1 sampling)
  bytes.push(0xff, 0xc0);
  pushU16(11);
  bytes.push(8);
  pushU16(height);
  pushU16(width);
  bytes.push(1, 1, 0x11, 0);

  // DC Huffman table 0: fixed 4-bit codes 0000..0111 for categories 0..7
  bytes.push(0xff, 0xc4);
  pushU16(2 + 1 + 16 + 8);
  bytes.push(0x00);
  bytes.push(0, 0, 0, 8, ...new Array<number>(12).fill(0));
  bytes.push(0, 1, 2, 3, 4, 5, 6, 7);

  // AC Huffman table 0: 1-bit EOB (0x00)
  bytes.push(0xff, 0xc4);
  pushU16(2 + 1 + 16 + 1);
  bytes.push(0x10);
  bytes.push(1, ...new Array<number>(15).fill(0));
  bytes.push(0x00);

  // SOS
  bytes.push(0xff, 0xda);
  pushU16(8);
  bytes.push(1, 1, 0x00, 0, 63, 0);

  let bitBuf = 0;
  let bitCount = 0;
  const writeBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bitBuf = (bitBuf << 1) | ((val >>> i) & 1);
      bitCount++;
      if (bitCount === 8) {
        bytes.push(bitBuf);
        if (bitBuf === 0xff) bytes.push(0x00);
        bitBuf = 0;
        bitCount = 0;
      }
    }
  };

  let prev = 0;
  for (const dc of blockDcs) {
    const diff = dc - prev;
    prev = dc;
    if (diff === 0) {
      writeBits(0, 4);
    } else {
      const cat = Math.floor(Math.log2(Math.abs(diff))) + 1;
      writeBits(cat, 4);
      const raw = diff > 0 ? diff : diff + ((1 << cat) - 1);
      writeBits(raw, cat);
    }
    writeBits(0, 1); // EOB AC
  }
  if (bitCount > 0) writeBits(0, 8 - bitCount);

  bytes.push(0xff, 0xd9); // EOI
  return new Uint8Array(bytes);
}

describe("computePhotoPerceptualHash", () => {
  test("extracts deterministic 64-bit dHash from baseline JPEG luminance DC gradient", () => {
    const decreasing: number[] = [];
    const increasing: number[] = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 9; c++) {
        decreasing.push((8 - c) * 2);
        increasing.push(c * 2);
      }
    }

    const hashA = computePhotoPerceptualHash(makeSyntheticBaselineJpeg(decreasing));
    const hashB = computePhotoPerceptualHash(makeSyntheticBaselineJpeg(decreasing));
    const hashC = computePhotoPerceptualHash(makeSyntheticBaselineJpeg(increasing));

    assert.equal(hashA, "ffffffffffffffff");
    assert.equal(hashA, hashB);
    assert.equal(hashC, "0000000000000000");
  });

  test("returns null safely on non-JPEG or synthetic placeholder bytes", () => {
    assert.equal(computePhotoPerceptualHash(new Uint8Array([0xff, 0xd8, 0xab, 0xab, 0xab])), null);
    assert.equal(computePhotoPerceptualHash(new Uint8Array([1, 2, 3, 4])), null);
  });
});
