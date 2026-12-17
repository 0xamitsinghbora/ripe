/**
 * Pure-TypeScript perceptual hashing (64-bit dHash) extracted directly from
 * baseline JPEG (`SOF0`) luminance DC coefficients so recompressed, EXIF-altered,
 * or slightly adjusted duplicate food photos hit the server cache without native dependencies.
 */

type HuffmanTable = {
  maxCode: Int32Array;
  minCode: Int32Array;
  valPtr: Int32Array;
  values: Uint8Array;
};

type FrameComponent = {
  id: number;
  h: number;
  v: number;
};

function buildHuffmanTable(counts: Uint8Array, values: Uint8Array): HuffmanTable {
  const maxCode = new Int32Array(17);
  const minCode = new Int32Array(17);
  const valPtr = new Int32Array(17);
  let code = 0;
  let k = 0;
  for (let len = 1; len <= 16; len++) {
    valPtr[len] = k;
    minCode[len] = code;
    const n = counts[len - 1] ?? 0;
    if (n > 0) {
      maxCode[len] = code + n - 1;
      k += n;
      code += n;
    } else {
      maxCode[len] = -1;
    }
    code <<= 1;
  }
  return { maxCode, minCode, valPtr, values };
}

class JpegBitReader {
  private pos: number;
  private bitBuf = 0;
  private bitCount = 0;

  constructor(private readonly bytes: Uint8Array, startPos: number) {
    this.pos = startPos;
  }

  resetBits(): void {
    this.bitBuf = 0;
    this.bitCount = 0;
  }

  nextBit(): number {
    while (this.bitCount === 0) {
      if (this.pos >= this.bytes.length) return -1;
      const b = this.bytes[this.pos++];
      if (b === 0xff) {
        if (this.pos >= this.bytes.length) return -1;
        const marker = this.bytes[this.pos++];
        if (marker === 0x00) {
          this.bitBuf = 0xff;
          this.bitCount = 8;
          return (this.bitBuf >>> --this.bitCount) & 1;
        }
        // Restart marker resets bitstream inside entropy segment.
        if (marker >= 0xd0 && marker <= 0xd7) {
          return -2;
        }
        return -1;
      }
      this.bitBuf = b;
      this.bitCount = 8;
    }
    return (this.bitBuf >>> --this.bitCount) & 1;
  }

  readBits(n: number): number | null {
    let val = 0;
    for (let i = 0; i < n; i++) {
      const bit = this.nextBit();
      if (bit < 0) return null;
      val = (val << 1) | bit;
    }
    return val;
  }

  decodeSymbol(table: HuffmanTable): number | null {
    let code = 0;
    for (let len = 1; len <= 16; len++) {
      const bit = this.nextBit();
      if (bit < 0) return null;
      code = (code << 1) | bit;
      if (table.maxCode[len] >= code) {
        const idx = table.valPtr[len] + (code - table.minCode[len]);
        return idx >= 0 && idx < table.values.length ? table.values[idx] : null;
      }
    }
    return null;
  }
}

function receiveExtend(reader: JpegBitReader, bits: number): number | null {
  if (bits === 0) return 0;
  const raw = reader.readBits(bits);
  if (raw === null) return null;
  const threshold = 1 << (bits - 1);
  return raw < threshold ? raw + ((-1 << bits) + 1) : raw;
}

/**
 * Extracts a 64-bit difference hash (16 hex characters) from a baseline JPEG (`SOF0`)
 * by sampling its luminance (`Y`) DC block grid down to 9x8. Returns `null` for
 * non-JPEG bytes, progressive JPEGs, or malformed buffers so callers stay completely safe.
 */
export function computePhotoPerceptualHash(bytes: Uint8Array): string | null {
  if (bytes.length < 32 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;

  let pos = 2;
  let width = 0;
  let height = 0;
  const frameComps: FrameComponent[] = [];
  const dcTables = new Map<number, HuffmanTable>();
  const acTables = new Map<number, HuffmanTable>();
  let restartInterval = 0;

  while (pos + 1 < bytes.length) {
    if (bytes[pos] !== 0xff) return null;
    while (pos < bytes.length && bytes[pos] === 0xff) pos++;
    if (pos >= bytes.length) break;
    const marker = bytes[pos++];
    if (marker === 0xd9) break; // EOI
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xd8 || marker === 0x01) continue;
    if (pos + 1 >= bytes.length) return null;
    const segLen = (bytes[pos] << 8) | bytes[pos + 1];
    if (segLen < 2 || pos + segLen > bytes.length) return null;

    if (marker === 0xc0) {
      // Baseline DCT (SOF0)
      if (segLen < 11) return null;
      height = (bytes[pos + 3] << 8) | bytes[pos + 4];
      width = (bytes[pos + 5] << 8) | bytes[pos + 6];
      const numComps = bytes[pos + 7];
      if (numComps < 1 || numComps > 4 || segLen < 8 + numComps * 3) return null;
      frameComps.length = 0;
      for (let i = 0; i < numComps; i++) {
        const off = pos + 8 + i * 3;
        const sf = bytes[off + 1];
        const h = sf >>> 4;
        const v = sf & 0x0f;
        if (h < 1 || h > 4 || v < 1 || v > 4) return null;
        frameComps.push({ id: bytes[off], h, v });
      }
    } else if (marker === 0xc2) {
      // Progressive JPEG (`SOF2`): multi-scan DC refinement is unsupported here.
      return null;
    } else if (marker === 0xc4) {
      let cur = pos + 2;
      const end = pos + segLen;
      while (cur + 17 <= end) {
        const header = bytes[cur++];
        const cls = header >>> 4;
        const id = header & 0x0f;
        const counts = bytes.subarray(cur, cur + 16);
        cur += 16;
        let total = 0;
        for (let i = 0; i < 16; i++) total += counts[i];
        if (cur + total > end) return null;
        const values = bytes.subarray(cur, cur + total);
        cur += total;
        const table = buildHuffmanTable(counts, values);
        if (cls === 0) dcTables.set(id, table);
        else if (cls === 1) acTables.set(id, table);
      }
    } else if (marker === 0xdd && segLen === 4) {
      restartInterval = (bytes[pos + 2] << 8) | bytes[pos + 3];
    } else if (marker === 0xda) {
      if (width < 16 || height < 16 || frameComps.length === 0) return null;
      const scanCount = bytes[pos + 2];
      if (scanCount < 1 || segLen < 6 + scanCount * 2) return null;

      const scanSpecs: { comp: FrameComponent; dc: HuffmanTable; ac: HuffmanTable }[] = [];
      for (let i = 0; i < scanCount; i++) {
        const id = bytes[pos + 3 + i * 2];
        const tables = bytes[pos + 4 + i * 2];
        const comp = frameComps.find((c) => c.id === id);
        const dc = dcTables.get(tables >>> 4);
        const ac = acTables.get(tables & 0x0f);
        if (!comp || !dc || !ac) return null;
        scanSpecs.push({ comp, dc, ac });
      }

      const maxH = Math.max(...frameComps.map((c) => c.h));
      const maxV = Math.max(...frameComps.map((c) => c.v));
      const mcuCols = Math.ceil(width / (8 * maxH));
      const mcuRows = Math.ceil(height / (8 * maxV));
      if (mcuCols < 1 || mcuRows < 1 || mcuCols * mcuRows > 30_000) return null;

      const luma = scanSpecs.at(0)?.comp;
      if (!luma) return null;
      const gridCols = mcuCols * luma.h;
      const gridRows = mcuRows * luma.v;
      const dcGrid = new Float64Array(gridCols * gridRows);
      const dcPrev = new Int32Array(scanSpecs.length);
      const reader = new JpegBitReader(bytes, pos + segLen);

      for (let my = 0; my < mcuRows; my++) {
        for (let mx = 0; mx < mcuCols; mx++) {
          const mcuIdx = my * mcuCols + mx;
          if (restartInterval > 0 && mcuIdx > 0 && mcuIdx % restartInterval === 0) {
            dcPrev.fill(0);
            reader.resetBits();
          }

          for (let ci = 0; ci < scanSpecs.length; ci++) {
            const spec = scanSpecs[ci];
            const blocks = scanCount === 1 ? 1 : spec.comp.h * spec.comp.v;
            for (let b = 0; b < blocks; b++) {
              const cat = reader.decodeSymbol(spec.dc);
              if (cat === null || cat > 15) return null;
              const diff = receiveExtend(reader, cat);
              if (diff === null) return null;
              dcPrev[ci] += diff;

              if (ci === 0) {
                const bx = b % spec.comp.h;
                const by = Math.floor(b / spec.comp.h);
                const gy = my * spec.comp.v + by;
                const gx = mx * spec.comp.h + bx;
                dcGrid[gy * gridCols + gx] = dcPrev[0];
              }

              // Advance stream past AC coefficients.
              let k = 1;
              while (k < 64) {
                const rs = reader.decodeSymbol(spec.ac);
                if (rs === null) return null;
                if (rs === 0x00) break; // EOB
                const run = rs >>> 4;
                const size = rs & 0x0f;
                if (rs === 0xf0) {
                  k += 16;
                  continue;
                }
                if (size > 15) return null;
                k += run + 1;
                if (size > 0 && reader.readBits(size) === null) return null;
              }
            }
          }
        }
      }

      // Pool luminance DC grid into 9x8 cells for scale-invariant dHash.
      const sample = new Float64Array(9 * 8);
      for (let r = 0; r < 8; r++) {
        const y0 = Math.floor((r * gridRows) / 8);
        const y1 = Math.max(y0 + 1, Math.floor(((r + 1) * gridRows) / 8));
        for (let c = 0; c < 9; c++) {
          const x0 = Math.floor((c * gridCols) / 9);
          const x1 = Math.max(x0 + 1, Math.floor(((c + 1) * gridCols) / 9));
          let sum = 0;
          let count = 0;
          for (let gy = y0; gy < y1; gy++) {
            for (let gx = x0; gx < x1; gx++) {
              sum += dcGrid[gy * gridCols + gx];
              count++;
            }
          }
          sample[r * 9 + c] = count > 0 ? sum / count : 0;
        }
      }

      let bitsHex = "";
      for (let r = 0; r < 8; r++) {
        let rowByte = 0;
        for (let c = 0; c < 8; c++) {
          rowByte = (rowByte << 1) | (sample[r * 9 + c] > sample[r * 9 + c + 1] ? 1 : 0);
        }
        bitsHex += rowByte.toString(16).padStart(2, "0");
      }
      return bitsHex;
    }

    pos += segLen;
  }

  return null;
}
