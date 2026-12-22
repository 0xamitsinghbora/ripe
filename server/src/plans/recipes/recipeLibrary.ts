import { readFile } from "node:fs/promises";
import { gunzip as gunzipCb } from "node:zlib";
import { promisify } from "node:util";
import type { CachedRecipe } from "./scaleRecipe";

const gunzip = promisify(gunzipCb);

/**
 * Recipes written ahead of time (scripts/recipes/prebuild.ts) for the meals
 * the plan engine makes, shipped with the server in
 * `data/recipes/india-recipes.json.gz` (or uncompressed `india-recipes.json`).
 * Keys are those of ./recipeKey.ts, so an entry from an older RECIPE_VERSION
 * is simply never asked for.
 */
export type RecipeLibraryFile = {
  formatVersion: 1;
  builtAt: string;
  model: string;
  recipes: Record<string, CachedRecipe>;
};

export type RecipeLibrary = {
  recipe: (key: string) => CachedRecipe | undefined;
  size: number;
};

export const RECIPE_LIBRARY_FILE = "india-recipes.json";
export const RECIPE_LIBRARY_GZ_FILE = `${RECIPE_LIBRARY_FILE}.gz`;

export function recipeLibrary(file?: Pick<RecipeLibraryFile, "recipes">): RecipeLibrary {
  const recipes = new Map(Object.entries(file?.recipes ?? {}));
  return { recipe: (key) => recipes.get(key), size: recipes.size };
}

/** The library in `path` (falling back to `${path}.gz`); an empty one when neither exists. */
export async function loadRecipeLibrary(path: string): Promise<RecipeLibrary> {
  let text: string;
  if (path.endsWith(".gz")) {
    try {
      const compressed = await readFile(path);
      text = (await gunzip(compressed)).toString("utf8");
    } catch {
      return recipeLibrary();
    }
  } else {
    try {
      text = await readFile(path, "utf8");
    } catch {
      try {
        const compressed = await readFile(`${path}.gz`);
        text = (await gunzip(compressed)).toString("utf8");
      } catch {
        return recipeLibrary();
      }
    }
  }
  const file = JSON.parse(text) as unknown;
  const version = (file as { formatVersion?: unknown }).formatVersion;
  if (version !== 1) throw new Error(`Unsupported ${RECIPE_LIBRARY_FILE} format ${String(version)}`);
  return recipeLibrary(file as RecipeLibraryFile);
}
