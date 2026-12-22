import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { gzipSync } from "node:zlib";
import { loadRecipeLibrary, type RecipeLibraryFile } from "../src/plans/recipes/recipeLibrary";

const SAMPLE_FILE: RecipeLibraryFile = {
  formatVersion: 1,
  builtAt: "2026-12-22T00:00:00.000Z",
  model: "gemini-3.5-flash-lite",
  recipes: {
    "recipe:v2:std:stove:dal": {
      foods: [{ name: "dal", grams: 150 }],
      recipe: {
        prepMinutes: 5,
        cookMinutes: 15,
        ingredients: [{ name: "toor dal", quantity: 50, unit: "g", kind: "metric", food: 0, allergens: [] }],
        steps: ["Rinse and boil the dal until soft."],
        tips: [],
      },
    },
  },
};

describe("loadRecipeLibrary", () => {
  test("loads plain JSON, direct .gz, and falls back from .json to .json.gz", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "ripe-recipes-"));
    try {
      const jsonPath = path.join(dir, "india-recipes.json");
      const gzPath = `${jsonPath}.gz`;

      // Missing both -> empty library
      const empty = await loadRecipeLibrary(jsonPath);
      assert.equal(empty.size, 0);

      // Only .gz exists -> .json falls back to .json.gz
      writeFileSync(gzPath, gzipSync(JSON.stringify(SAMPLE_FILE)));
      const fromFallback = await loadRecipeLibrary(jsonPath);
      assert.equal(fromFallback.size, 1);
      assert.equal(fromFallback.recipe("recipe:v2:std:stove:dal")?.foods[0]?.name, "dal");

      // Direct .gz path
      const fromGz = await loadRecipeLibrary(gzPath);
      assert.equal(fromGz.size, 1);

      // Plain .json takes precedence when present
      const plain: RecipeLibraryFile = { ...SAMPLE_FILE, recipes: {} };
      writeFileSync(jsonPath, JSON.stringify(plain));
      const fromPlain = await loadRecipeLibrary(jsonPath);
      assert.equal(fromPlain.size, 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
