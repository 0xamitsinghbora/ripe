/**
 * Loads the built assets from disk into the same store the server uses.
 *
 * Shared by `inspect.ts`, `pinCatalog.ts` and `verify.ts` so build-time tooling
 * exercises the exact decode and query path that ships, rather than a
 * reimplementation that could quietly disagree with it.
 */

import path from "node:path";

import type { FoodStore } from "../../src/food/fdc/foodStore";
import loadFoodStore from "../../src/food/fdc/loadStore";
import type { FdcTextIndex } from "../../src/food/fdc/indexFormat";

const OUTPUT_DIRECTORY = path.join("data", "food");

export type BuiltDatabase = {
  store: FoodStore;
  index: FdcTextIndex;
};

export default function loadBuilt(): Promise<BuiltDatabase> {
  return loadFoodStore(OUTPUT_DIRECTORY);
}
