import { readFile } from "node:fs/promises";
import path from "node:path";
import { decodeNutrientBlock } from "./binary";
import createFoodStore, { type FoodStore } from "./foodStore";
import { assertValidTextIndex, type FdcTextIndex } from "./indexFormat";
import { NUTRIENT_COLUMNS } from "./nutrientSpec";

export type LoadedFoodDatabase = { store: FoodStore; index: FdcTextIndex };

/**
 * Loads the FDC database built by `npm run food-db:build` from `directory`
 * (`fdc-nutrients.bin` + `fdc-index.bin`). About 5 MB, read once at startup.
 */
export default async function loadFoodStore(directory: string): Promise<LoadedFoodDatabase> {
  let nutrientBytes: Buffer;
  let indexText: string;
  try {
    [nutrientBytes, indexText] = await Promise.all([
      readFile(path.join(directory, "fdc-nutrients.bin")),
      readFile(path.join(directory, "fdc-index.bin"), "utf8"),
    ]);
  } catch {
    throw new Error(
      `No FDC database in ${directory}. Run "npm run food-db:build" in server/.`
    );
  }

  const block = decodeNutrientBlock(nutrientBytes);
  const index = JSON.parse(indexText) as FdcTextIndex;
  assertValidTextIndex(index, NUTRIENT_COLUMNS);

  if (index.foodCount !== block.foodCount) {
    throw new Error(
      `FDC assets disagree: ${String(block.foodCount)} nutrient rows, ${String(index.foodCount)} index rows. Rebuild with "npm run food-db:build".`
    );
  }

  return { store: createFoodStore(block, index), index };
}
