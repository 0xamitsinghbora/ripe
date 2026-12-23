import { readFile } from "node:fs/promises";
import { gunzip as gunzipCb, gunzipSync, gzipSync } from "node:zlib";
import { promisify } from "node:util";
import { fnv1a32 } from "../../../../shared/math";
import type { CachedRecipe } from "./scaleRecipe";

const gunzip = promisify(gunzipCb);

const BUCKET_COUNT = 64;
const LRU_MAX_ENTRIES = 256;

/**
 * Recipes written ahead of time (scripts/recipes/prebuild.ts) for the meals
 * the plan engine makes, shipped with the server in
 * `data/recipes/india-recipes.json.gz` (or uncompressed `india-recipes.json`).
 * Keys are those of ./recipeKey.ts, so an entry from an older RECIPE_VERSION
 * is simply never asked for.
 *
 * Entries are partitioned into 64 gzipped in-memory buckets (`fnv1a32(key) & 63`)
 * with a small parsed LRU cache so 20,000+ recipes occupy ~10 MB RSS per worker
 * instead of ~115 MB of hydrated JS objects (see ISSUE-0113).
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

export function recipeLibrary(file?: Pick<RecipeLibraryFile, "recipes">): RecipeLibrary {
  const entries = Object.entries(file?.recipes ?? {});
  if (entries.length === 0) {
    return { recipe: () => undefined, size: 0 };
  }

  // Partition into compact gzipped JSON buckets so large libraries stay off the V8 heap.
  const buckets: (Buffer | null)[] = new Array<Buffer | null>(BUCKET_COUNT).fill(null);
  const rawBuckets: Record<string, CachedRecipe>[] = Array.from({ length: BUCKET_COUNT }, () => ({}));
  for (const [key, value] of entries) {
    const idx = fnv1a32(key) & (BUCKET_COUNT - 1);
    rawBuckets[idx][key] = value;
  }
  for (let i = 0; i < BUCKET_COUNT; i++) {
    const obj = rawBuckets[i];
    if (Object.keys(obj).length > 0) {
      buckets[i] = gzipSync(JSON.stringify(obj), { level: 6 });
    }
  }

  const lru = new Map<string, CachedRecipe | null>();
  const touchLru = (key: string, value: CachedRecipe | null) => {
    lru.delete(key);
    lru.set(key, value);
    if (lru.size > LRU_MAX_ENTRIES) {
      const oldest = lru.keys().next().value;
      if (oldest !== undefined) lru.delete(oldest);
    }
  };

  return {
    recipe: (key) => {
      if (lru.has(key)) {
        const hit = lru.get(key) ?? null;
        touchLru(key, hit);
        return hit ?? undefined;
      }
      const bucket = buckets[fnv1a32(key) & (BUCKET_COUNT - 1)];
      if (!bucket) return undefined;
      const parsed = JSON.parse(gunzipSync(bucket).toString("utf8")) as Record<string, CachedRecipe>;
      const found = Object.prototype.hasOwnProperty.call(parsed, key) ? parsed[key] : undefined;
      touchLru(key, found ?? null);
      return found;
    },
    size: entries.length,
  };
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
