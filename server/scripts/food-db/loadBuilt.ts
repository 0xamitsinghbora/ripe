/**
 * Loads the built assets from disk into the same store the server uses.
 *
 * Shared by `inspect.ts`, `pinCatalog.ts` and `verify.ts` so build-time tooling
 * exercises the exact decode and query path that ships, rather than a
 * reimplementation that could quietly disagree with it.
 */

import path from "node:path";

import { FOOD_CATALOG } from "../../src/food/catalog/foodCatalog";
import type { FoodStore } from "../../src/food/fdc/foodStore";
import loadFoodStore from "../../src/food/fdc/loadStore";
import type { FdcTextIndex } from "../../src/food/fdc/indexFormat";

const OUTPUT_DIRECTORY = path.join("data", "food");

export type BuiltDatabase = {
  store: FoodStore;
  index: FdcTextIndex;
};

/** Every distinct FDC query requested by `FOOD_CATALOG` and the entry labels that use it. */
export function collectFoodCatalogQueries(): Map<string, string[]> {
  const queries = new Map<string, string[]>();
  const add = (query: string, origin: string) => {
    const existing = queries.get(query);
    if (existing) existing.push(origin);
    else queries.set(query, [origin]);
  };

  for (const entry of FOOD_CATALOG) {
    if (entry.components && entry.components.length > 0) {
      for (const component of entry.components) {
        add(component.query, `${entry.label} component`);
      }
      continue;
    }
    add(entry.query ?? entry.label, entry.label);
  }
  return queries;
}

export default function loadBuilt(): Promise<BuiltDatabase> {
  return loadFoodStore(OUTPUT_DIRECTORY);
}
