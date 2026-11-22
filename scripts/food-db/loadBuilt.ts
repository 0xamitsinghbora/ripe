/**
 * Loads the built assets from disk into the same store the app uses.
 *
 * Shared by `inspect.ts`, `pinCatalog.ts` and `verify.ts` so build-time tooling
 * exercises the exact decode and query path that ships, rather than a
 * reimplementation that could quietly disagree with it.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";

import { decodeNutrientBlock } from "../../lib/fdc/binary";
import createFoodStore, { type FoodStore } from "../../lib/fdc/foodStore";
import {
  assertValidTextIndex,
  type FdcTextIndex,
} from "../../lib/fdc/indexFormat";
import { NUTRIENT_COLUMNS } from "../../lib/fdc/nutrientSpec";

const OUTPUT_DIRECTORY = path.join("assets", "food");

export type BuiltDatabase = {
  store: FoodStore;
  index: FdcTextIndex;
};

export default async function loadBuilt(): Promise<BuiltDatabase> {
  let nutrientBytes: Buffer;
  let indexText: string;

  try {
    [nutrientBytes, indexText] = await Promise.all([
      readFile(path.join(OUTPUT_DIRECTORY, "fdc-nutrients.bin")),
      readFile(path.join(OUTPUT_DIRECTORY, "fdc-index.bin"), "utf8"),
    ]);
  } catch {
    throw new Error(
      'No built database found in assets/food. Run "npm run food-db:build" first.'
    );
  }

  const block = decodeNutrientBlock(nutrientBytes);
  const index = JSON.parse(indexText) as FdcTextIndex;
  assertValidTextIndex(index, NUTRIENT_COLUMNS);

  if (index.foodCount !== block.foodCount) {
    throw new Error(
      `Asset mismatch: nutrient block has ${String(
        block.foodCount
      )} rows, index has ${String(index.foodCount)}`
    );
  }

  return { store: createFoodStore(block, index), index };
}
