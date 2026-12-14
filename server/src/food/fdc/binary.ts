/**
 * Binary layout for the bundled FDC nutrient block.
 *
 * Numbers are stored as a flat Float32 matrix rather than JSON: ~8k foods x 37
 * nutrients is 1.2 MB binary against roughly 4 MB of JSON that would also need
 * parsing on a cold start. A typed-array view over the asset bytes costs
 * nothing.
 *
 * Text (descriptions, categories, search index) lives in a separate JSON asset.
 * Keeping it out of here means the runtime never needs `TextDecoder`, which
 * Hermes does not reliably provide — `expo-file-system`'s `File.text()` handles
 * the decoding natively instead.
 *
 * Shared by `scripts/food-db/build.ts` (encode) and `foodStore.ts`
 * (decode), so the two can never disagree about the layout.
 *
 * ```
 *  0   magic            8 bytes, ASCII "HOSFDC01"
 *  8   formatVersion    uint32
 * 12   foodCount        uint32
 * 16   nutrientCount    uint32
 * 20   reserved         uint32 (0)
 * 24   fdcIds           int32   [foodCount]
 *  +   dataTypes        uint8   [foodCount]      (see DATA_TYPE_CODES)
 *  +   padding          to a 4-byte boundary
 *  +   nutrients        float32 [foodCount * nutrientCount], row-major
 * ```
 *
 * A missing nutrient is stored as NaN, not 0. The distinction matters: every
 * consumer uses fallback chains like `sugarsTotal ?? totalSugars ?? 0`, and a
 * stored zero would swallow the fallback and report a real 0 g where the source
 * simply had no measurement.
 */

import type { FdcRawNutrients, FoodIdentity } from "../../../../shared/domain";
import { NUTRIENT_COLUMNS, NUTRIENT_COLUMN_COUNT } from "./nutrientSpec";

const FDC_BINARY_MAGIC = "HOSFDC01";

/** Bump on any layout or column-order change. Decode rejects a mismatch. */
const FDC_BINARY_FORMAT_VERSION = 1;

const HEADER_BYTES = 24;

type FdcDataType = Extract<FoodIdentity, { source: "fdc" }>["dataType"];

/** Stored code for each data type. Append only. */
const DATA_TYPE_CODES: Record<FdcDataType, number> = {
  Foundation: 0,
  Legacy: 1,
  Survey: 2,
};

const DATA_TYPE_BY_CODE: FdcDataType[] = ["Foundation", "Legacy", "Survey"];

const API_DATA_TYPE_BY_CODE = ["Foundation", "SR Legacy", "Survey (FNDDS)"] as const;

/** Decoded numeric block. Row index is the key shared with the text index. */
export type FdcNutrientBlock = {
  foodCount: number;
  nutrientCount: number;
  /** FDC id per row. */
  fdcIds: Int32Array;
  /** Data-type code per row. */
  dataTypes: Uint8Array;
  /** Row-major nutrient matrix, NaN where the source had no value. */
  nutrients: Float32Array;
};

export type EncodableFood = {
  fdcId: number;
  dataType: FdcDataType;
  /** One entry per `NUTRIENT_COLUMNS` slot; NaN for absent. */
  nutrients: Float32Array;
};

function align4(value: number): number {
  return (value + 3) & ~3;
}

/** Byte offsets of each section for a given row count. */
function layout(foodCount: number, nutrientCount: number) {
  const fdcIds = HEADER_BYTES;
  const dataTypes = fdcIds + foodCount * 4;
  const nutrients = align4(dataTypes + foodCount);
  return {
    fdcIds,
    dataTypes,
    nutrients,
    totalBytes: nutrients + foodCount * nutrientCount * 4,
  };
}

/** Serializes rows into the bundled asset's byte layout. */
export function encodeNutrientBlock(foods: EncodableFood[]): Uint8Array {
  const foodCount = foods.length;
  const nutrientCount = NUTRIENT_COLUMN_COUNT;
  const offsets = layout(foodCount, nutrientCount);

  const bytes = new Uint8Array(offsets.totalBytes);
  const view = new DataView(bytes.buffer);

  for (let i = 0; i < FDC_BINARY_MAGIC.length; i += 1) {
    bytes[i] = FDC_BINARY_MAGIC.charCodeAt(i);
  }
  view.setUint32(8, FDC_BINARY_FORMAT_VERSION, true);
  view.setUint32(12, foodCount, true);
  view.setUint32(16, nutrientCount, true);
  view.setUint32(20, 0, true);

  const fdcIds = new Int32Array(bytes.buffer, offsets.fdcIds, foodCount);
  const dataTypes = new Uint8Array(bytes.buffer, offsets.dataTypes, foodCount);
  const nutrients = new Float32Array(
    bytes.buffer,
    offsets.nutrients,
    foodCount * nutrientCount
  );

  foods.forEach((food, row) => {
    if (food.nutrients.length !== nutrientCount) {
      throw new Error(
        `Row ${String(row)} (fdcId ${String(food.fdcId)}) has ${String(
          food.nutrients.length
        )} nutrients, expected ${String(nutrientCount)}`
      );
    }
    fdcIds[row] = food.fdcId;
    dataTypes[row] = DATA_TYPE_CODES[food.dataType];
    nutrients.set(food.nutrients, row * nutrientCount);
  });

  return bytes;
}

/**
 * Reads the byte layout back.
 *
 * @param source Asset bytes. Copied, because a typed-array view needs 4-byte
 *   alignment and an asset read gives no such guarantee.
 * @throws Error when the magic, version or column count does not match this
 *   build — a stale asset paired with a newer app must fail loudly rather than
 *   silently read nutrients out of the wrong columns.
 */
export function decodeNutrientBlock(source: Uint8Array): FdcNutrientBlock {
  const aligned = new Uint8Array(source.length);
  aligned.set(source);
  const buffer = aligned.buffer;
  const view = new DataView(buffer);

  if (aligned.length < HEADER_BYTES) {
    throw new Error("FDC database asset is truncated");
  }

  let magic = "";
  for (let i = 0; i < FDC_BINARY_MAGIC.length; i += 1) {
    magic += String.fromCharCode(aligned[i]);
  }
  if (magic !== FDC_BINARY_MAGIC) {
    throw new Error(`FDC database asset has bad magic "${magic}"`);
  }

  const formatVersion = view.getUint32(8, true);
  if (formatVersion !== FDC_BINARY_FORMAT_VERSION) {
    throw new Error(
      `FDC database asset is format v${String(formatVersion)}, expected v${String(
        FDC_BINARY_FORMAT_VERSION
      )}. Rebuild it with "npm run food-db:build".`
    );
  }

  const foodCount = view.getUint32(12, true);
  const nutrientCount = view.getUint32(16, true);
  if (nutrientCount !== NUTRIENT_COLUMN_COUNT) {
    throw new Error(
      `FDC database asset stores ${String(nutrientCount)} nutrients, this build expects ${String(
        NUTRIENT_COLUMN_COUNT
      )}. Rebuild it with "npm run food-db:build".`
    );
  }

  const offsets = layout(foodCount, nutrientCount);
  if (aligned.length < offsets.totalBytes) {
    throw new Error("FDC database asset is truncated");
  }

  return {
    foodCount,
    nutrientCount,
    fdcIds: new Int32Array(buffer, offsets.fdcIds, foodCount),
    dataTypes: new Uint8Array(buffer, offsets.dataTypes, foodCount),
    nutrients: new Float32Array(
      buffer,
      offsets.nutrients,
      foodCount * nutrientCount
    ),
  };
}

/** Data type for a stored code, defaulting to Foundation on an unknown code. */
export function dataTypeFromCode(code: number): FdcDataType {
  return DATA_TYPE_BY_CODE[code] ?? "Foundation";
}

/** FDC API `dataType` string for a stored code, matching `rankCandidates.DATA_TYPE_WEIGHT`. */
export function apiDataTypeFromCode(code: number): string {
  return API_DATA_TYPE_BY_CODE[code] ?? "Foundation";
}

/**
 * Expands one row of the matrix into the app's nutrient shape.
 *
 * NaN columns are omitted rather than zeroed, which is what keeps the `??`
 * fallback chains in `getFoodNutrients` and `computeHealthScore` meaningful.
 */
export function readNutrientRow(
  block: FdcNutrientBlock,
  row: number
): FdcRawNutrients {
  const base = row * block.nutrientCount;
  const result: Record<string, number> = {};

  for (let column = 0; column < NUTRIENT_COLUMN_COUNT; column += 1) {
    const value = block.nutrients[base + column];
    if (Number.isNaN(value)) continue;
    result[NUTRIENT_COLUMNS[column]] = value;
  }

  return result;
}
