/**
 * Generates `assets/nutrition/seed-cache.json` from the bundled FDC database.
 *
 * Resolves every catalog query (and dish component query) through the pinned FDC
 * row, reads macros + energy, and writes a minimal JSON map the app can use to
 * pre-populate MMKV on first launch.
 *
 *   npm run nutrition:build
 */

import { writeFile } from "node:fs/promises";
import path from "node:path";

import { QUERY_PINS } from "../../lib/fdc/queryPins";
import { FOOD_CATALOG } from "../../lib/vision/foodCatalog";
import loadBuilt from "../food-db/loadBuilt";
import { lookup } from "../../lib/workout/utils/safeAccess";

const OUTPUT_FILE = path.join("assets", "nutrition", "seed-cache.json");

type SeedEntry = {
  name: string;
  macroNutrients: { protein: number; fat: number; carbs: number };
  nutrients: {
    energy: number;
    protein: number;
    totalLipidFat: number;
    carbohydrateByDifference: number;
  };
};

function collectQueries(): Set<string> {
  const queries = new Set<string>();
  for (const entry of FOOD_CATALOG) {
    const query = entry.query ?? entry.label;
    queries.add(query);
    if (entry.components) {
      for (const component of entry.components) {
        queries.add(component.query);
      }
    }
  }
  return queries;
}

async function main() {
  const { store } = await loadBuilt();
  const queries = collectQueries();
  const seed: Record<string, SeedEntry> = {};
  const missing: string[] = [];

  for (const query of queries) {
    const fdcId = lookup(QUERY_PINS, query);
    if (fdcId === undefined) {
      missing.push(query);
      continue;
    }

    const food = store.getFood(fdcId);
    if (!food) {
      missing.push(query);
      continue;
    }

    const macros = food.macroNutrients;
    const energy = macros.protein * 4 + macros.carbs * 4 + macros.fat * 9;

    seed[query] = {
      name: food.name.en,
      macroNutrients: macros,
      nutrients: {
        energy,
        protein: macros.protein,
        totalLipidFat: macros.fat,
        carbohydrateByDifference: macros.carbs,
      },
    };
  }

  await writeFile(OUTPUT_FILE, JSON.stringify(seed, null, 2) + "\n");

  const count = Object.keys(seed).length;
  console.log(`Wrote ${String(count)} entries to ${OUTPUT_FILE}`);
  if (missing.length > 0) {
    console.warn(`Missing pins or FDC rows (${String(missing.length)}):`);
    for (const q of missing) console.warn(`  - ${q}`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
