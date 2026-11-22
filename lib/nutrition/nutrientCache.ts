import { storage } from "../storage/mmkv";
import { fetchNutrients } from "../server/api";
import type { Food, FoodIdentity, MacroNutrients, FdcRawNutrients } from "../db/types";
import logError from "../utils/logError";
import seedCacheJson from "../../assets/nutrition/seed-cache.json";

/**
 * Server-backed nutrient cache.
 *
 * Replaces the bundled FDC database. Nutrients are fetched from the server on
 * first lookup and persisted locally in MMKV so subsequent lookups are instant
 * and offline-capable. The cache grows organically with what the user actually
 * eats rather than shipping 3 MB of data they mostly don't need.
 */

const CACHE_PREFIX = "nutrient:";

type CachedFood = {
  name: string;
  macroNutrients: MacroNutrients;
  nutrients: FdcRawNutrients;
};

function cacheKey(query: string): string {
  return `${CACHE_PREFIX}${query.toLowerCase().trim()}`;
}

function readCache(query: string): CachedFood | null {
  const key = cacheKey(query);
  const raw = storage.getString(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CachedFood;
  } catch {
    return null;
  }
}

function writeCache(query: string, food: CachedFood): void {
  storage.set(cacheKey(query), JSON.stringify(food));
}

export async function resolveNutrients(query: string): Promise<Food | null> {
  const cached = readCache(query);
  if (cached) return cachedToFood(query, cached);

  const result = await fetchNutrients(query);
  if (!result) return null;

  const food: CachedFood = {
    name: result.name,
    macroNutrients: result.macroNutrientsPer100g,
    nutrients: mapToFdcRaw(result.macroNutrientsPer100g),
  };

  writeCache(query, food);
  return cachedToFood(query, food);
}

function cachedToFood(query: string, cached: CachedFood): Food {
  const identity: FoodIdentity = { source: "manual", id: query };
  return {
    identity,
    name: { en: cached.name },
    macroNutrients: cached.macroNutrients,
    nutrients: cached.nutrients,
  };
}

function mapToFdcRaw(macros: MacroNutrients): FdcRawNutrients {
  return {
    protein: macros.protein,
    totalLipidFat: macros.fat,
    carbohydrateByDifference: macros.carbs,
    energy: macros.protein * 4 + macros.carbs * 4 + macros.fat * 9,
  };
}

const SEEDED_KEY = "nutrient:_seeded";

/**
 * Populates MMKV from the bundled seed JSON on first launch.
 * No-ops if already seeded.
 */
export function loadSeedCache(): void {
  if (storage.getBoolean(SEEDED_KEY)) return;

  const entries = seedCacheJson as Record<string, CachedFood>;
  for (const [query, food] of Object.entries(entries)) {
    const key = cacheKey(query);
    if (!storage.getString(key)) {
      storage.set(key, JSON.stringify(food));
    }
  }

  storage.set(SEEDED_KEY, true);
}

/**
 * Checks if nutrients are available locally (cached) for a given query.
 * Used to show sync status in UI without triggering a network request.
 */
export function hasLocalNutrients(query: string): boolean {
  return readCache(query) !== null;
}

/**
 * Pre-fetches nutrients for multiple queries. Fetches only those not already
 * cached. Errors are swallowed per-item so one failure doesn't block the rest.
 */
export async function prefetchNutrients(queries: string[]): Promise<void> {
  const missing = queries.filter((q) => !readCache(q));
  await Promise.allSettled(
    missing.map(async (query) => {
      try {
        await resolveNutrients(query);
      } catch (error) {
        logError("prefetchNutrients failed for query", error);
      }
    })
  );
}
