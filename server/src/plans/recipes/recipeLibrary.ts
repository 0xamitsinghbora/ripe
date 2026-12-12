import { readFile } from "node:fs/promises";
import type { CachedRecipe, RecipeTranslation } from "./scaleRecipe";

/**
 * Recipes written ahead of time (scripts/recipes/prebuild.ts) for the meals
 * the plan engine makes, shipped with the server in
 * `data/recipes/india-recipes.json`. Keys are those of ./recipeKey.ts, so an
 * entry from an older RECIPE_VERSION is simply never asked for.
 */
export type RecipeLibraryFile = {
  formatVersion: 1;
  builtAt: string;
  model: string;
  recipes: Record<string, CachedRecipe>;
  translations: Record<string, RecipeTranslation>;
};

export type RecipeLibrary = {
  recipe: (key: string) => CachedRecipe | undefined;
  translation: (key: string) => RecipeTranslation | undefined;
  size: number;
};

export const RECIPE_LIBRARY_FILE = "india-recipes.json";

export function recipeLibrary(file?: Pick<RecipeLibraryFile, "recipes" | "translations">): RecipeLibrary {
  const recipes = new Map(Object.entries(file?.recipes ?? {}));
  const translations = new Map(Object.entries(file?.translations ?? {}));
  return { recipe: (key) => recipes.get(key), translation: (key) => translations.get(key), size: recipes.size };
}

/** The library in `path`; an empty one when there is no file yet. */
export async function loadRecipeLibrary(path: string): Promise<RecipeLibrary> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch {
    return recipeLibrary();
  }
  const file = JSON.parse(text) as unknown;
  const version = (file as { formatVersion?: unknown }).formatVersion;
  if (version !== 1) throw new Error(`Unsupported ${RECIPE_LIBRARY_FILE} format ${String(version)}`);
  return recipeLibrary(file as RecipeLibraryFile);
}
