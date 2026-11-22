import { Asset } from "expo-asset";
import { File } from "expo-file-system";

import { decodeNutrientBlock } from "./binary";
import createFoodStore, { type FoodStore } from "./foodStore";
import { assertValidTextIndex, type FdcTextIndex } from "./indexFormat";
import { NUTRIENT_COLUMNS } from "./nutrientSpec";

/**
 * Loads the bundled FDC food database.
 *
 * Two assets, built by `npm run food-db:build`:
 *
 * - `fdc-nutrients.bin` a Float32 matrix, read as bytes and viewed in place
 * - `fdc-index.bin`     UTF-8 JSON names, categories and the search index
 *
 * Both use the `.bin` extension so Metro treats them as assets rather than
 * source. A `.json` extension would make Metro inline the index into the JS
 * bundle and parse it at import time, which is exactly what we are avoiding.
 *
 * Loaded lazily on the first food lookup and cached for the app's lifetime.
 * Roughly 2 MB of asset, so this is one read, not a per-lookup cost.
 */

// Static requires, so Metro registers both files as bundled assets.
/* eslint-disable @typescript-eslint/no-require-imports */
const NUTRIENT_MODULE = require("../../assets/food/fdc-nutrients.bin") as number;
const INDEX_MODULE = require("../../assets/food/fdc-index.bin") as number;
/* eslint-enable @typescript-eslint/no-require-imports */

async function localUri(assetModule: number): Promise<string> {
  const asset = Asset.fromModule(assetModule);
  if (!asset.localUri) await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  if (!uri) throw new Error("Bundled food database asset has no local URI");
  return uri;
}

async function load(): Promise<FoodStore> {
  const [nutrientUri, indexUri] = await Promise.all([
    localUri(NUTRIENT_MODULE),
    localUri(INDEX_MODULE),
  ]);

  // `File.text()` decodes UTF-8 natively. Doing it in JS would need TextDecoder,
  // which Hermes does not reliably provide.
  const [nutrientBytes, indexText] = await Promise.all([
    new File(nutrientUri).bytes(),
    new File(indexUri).text(),
  ]);

  const block = decodeNutrientBlock(nutrientBytes);
  const index = JSON.parse(indexText) as FdcTextIndex;
  assertValidTextIndex(index, NUTRIENT_COLUMNS);

  if (index.foodCount !== block.foodCount) {
    throw new Error(
      `Food database assets disagree: ${String(block.foodCount)} nutrient rows, ${String(
        index.foodCount
      )} index rows. Rebuild with "npm run food-db:build".`
    );
  }

  return createFoodStore(block, index);
}

let pending: Promise<FoodStore> | null = null;

/**
 * Returns the food database, loading it on first call.
 *
 * A failed load is not cached, so a transient asset read error does not
 * permanently break food lookups for the session.
 */
export default function getFoodDatabase(): Promise<FoodStore> {
  pending ??= load().catch((error: unknown) => {
    pending = null;
    throw error;
  });
  return pending;
}

/**
 * Warms the database up.
 *
 * Called alongside the CLIP model warm-up when the camera opens, so the asset
 * read overlaps with the user framing their shot instead of landing after the
 * shutter.
 */
export async function prepareFoodDatabase(): Promise<void> {
  await getFoodDatabase();
}
