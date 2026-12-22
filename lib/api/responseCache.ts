import type {
  BatchPrepRequest,
  CheckInNarrateRequest,
  CheckInNarrateResponse,
  CheckInRecalibrateRequest,
  MealPlanRequest,
  MealRecipeRequest,
  ParsePlanConstraintsRequest,
  ParsePlanConstraintsResponse,
  ParseWorkoutConstraintsRequest,
  ParseWorkoutConstraintsResponse,
  PersonalContext,
  ProductCheckRequest,
  ProductCheckResponse,
  ProductSwapsRequest,
  ProductSwapsResponse,
  RecipeCatalogResponse,
  RecipeCravingRequest,
  RecipeImportUrlRequest,
  VoiceWorkoutParseRequest,
  VoiceWorkoutParseResponse,
  WorkoutProgressionRequest,
} from "@/shared/api";
import { DAY_MS, fnv1a32, normalizeName } from "@/shared/math";

export const LAST_RECALIBRATE_KEY = "api_cache:last_checkin_recalibrate";

/** Minimal key-value store matching MMKV's string methods so tests run in Node. */
export type KeyValueStore = {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string) => void;
  delete: (key: string) => void;
};

export const DEFAULT_API_CACHE_TTL_MS = 30 * DAY_MS;

export const API_CACHE_BUCKETS = {
  text: "api_cache:text",
  checkin: "api_cache:checkin",
  swaps: "api_cache:swaps",
  planConstraints: "api_cache:plan_constraints",
  workoutConstraints: "api_cache:workout_constraints",
  voiceWorkout: "api_cache:voice_workout",
  recipeCatalog: "api_cache:recipe_catalog",
  workoutEval: "api_cache:workout_eval",
  planFeasibility: "api_cache:plan_feasibility",
  productCheck: "api_cache:product_check",
  checkInEval: "api_cache:checkin_eval",
} as const;

type TimedEntry<V> = { value: V; at: number };

const inFlightByStore = new WeakMap<KeyValueStore, Map<string, Promise<unknown>>>();

function readBucket(store: KeyValueStore, bucketKey: string): Partial<Record<string, TimedEntry<unknown>>> {
  const raw = store.getString(bucketKey);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Partial<Record<string, TimedEntry<unknown>>> | null;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function readCachedEntry(
  store: KeyValueStore,
  bucketKey: string,
  entryKey: string,
  maxAgeMs = DEFAULT_API_CACHE_TTL_MS,
  now = Date.now(),
): unknown {
  const hit = readBucket(store, bucketKey)[entryKey];
  if (!hit) return null;
  if (now - hit.at > maxAgeMs) return null;
  return hit.value;
}

export function writeCachedEntry(
  store: KeyValueStore,
  bucketKey: string,
  entryKey: string,
  value: unknown,
  maxEntries: number,
  now = Date.now(),
): void {
  const entries = Object.entries({
    ...readBucket(store, bucketKey),
    [entryKey]: { value, at: now },
  })
    .sort((a, b) => (b[1]?.at ?? 0) - (a[1]?.at ?? 0))
    .slice(0, maxEntries);
  store.set(bucketKey, JSON.stringify(Object.fromEntries(entries)));
}

/**
 * Serves from `store` when fresh, coalesces concurrent identical in-flight requests,
 * and persists the result only when `shouldCache` returns true.
 */
export async function withClientCache<V>(params: {
  store: KeyValueStore;
  bucketKey: string;
  entryKey: string;
  maxEntries: number;
  maxAgeMs?: number;
  shouldCache?: (value: V) => boolean;
  fetcher: () => Promise<V>;
}): Promise<V> {
  const {
    store,
    bucketKey,
    entryKey,
    maxEntries,
    maxAgeMs = DEFAULT_API_CACHE_TTL_MS,
    shouldCache = () => true,
    fetcher,
  } = params;

  const cached = readCachedEntry(store, bucketKey, entryKey, maxAgeMs) as V | null;
  if (cached !== null) return cached;

  const flightKey = `${bucketKey}::${entryKey}`;
  return coalesceInFlight(store, flightKey, async () => {
    const secondHit = readCachedEntry(store, bucketKey, entryKey, maxAgeMs) as V | null;
    if (secondHit !== null) return secondHit;
    const value = await fetcher();
    if (shouldCache(value)) {
      writeCachedEntry(store, bucketKey, entryKey, value, maxEntries);
    }
    return value;
  });
}

/** Deduplicates concurrent in-flight promises for the same logical key. */
export function coalesceInFlight<V>(
  store: KeyValueStore,
  flightKey: string,
  fetcher: () => Promise<V>,
): Promise<V> {
  let map = inFlightByStore.get(store);
  if (!map) {
    map = new Map();
    inFlightByStore.set(store, map);
  }
  const existing = map.get(flightKey) as Promise<V> | undefined;
  if (existing) return existing;

  const promise = fetcher().finally(() => {
    map.delete(flightKey);
  });
  map.set(flightKey, promise);
  return promise;
}

export function clearAllApiResponseCaches(store: KeyValueStore): void {
  for (const key of Object.values(API_CACHE_BUCKETS)) {
    store.delete(key);
  }
}

export function clearLastCheckInRecalibrationKey(store: KeyValueStore): void {
  store.delete(LAST_RECALIBRATE_KEY);
}

// --- Deterministic Cache Key Builders ---------------------------------------

function hashPersonal(personal?: PersonalContext): string {
  if (!personal) return "0";
  const containers = (personal.containers ?? [])
    .map((c) => `${normalizeName(c.name)}:${c.kind}:${Math.round(c.ml)}`)
    .sort();
  const renames = Object.entries(personal.renames ?? {})
    .map(([k, v]) => `${normalizeName(k)}=${normalizeName(v)}`)
    .sort();
  const portions = Object.entries(personal.portions ?? {})
    .map(([k, v]) => `${normalizeName(k)}=${Math.round(v)}`)
    .sort();
  const unitScale = Object.entries(personal.unitScale ?? {})
    .map(([k, v]) => `${k}=${v}`)
    .sort();
  return fnv1a32(JSON.stringify({ containers, renames, portions, unitScale })).toString(36);
}

export function textAnalysisCacheKey(body: {
  description: string;
  personal?: PersonalContext;
  allowModel?: boolean;
}): string {
  // t2: older entries hold foods guessed from text that wasn't food.
  const suffix = body.allowModel === false ? ":det" : "";
  return `t2:${fnv1a32(normalizeName(body.description)).toString(36)}:${hashPersonal(body.personal)}${suffix}`;
}

export function checkInNarrativeCacheKey({ summary, unit }: CheckInNarrateRequest): string {
  // c2: older entries hold the old, technical wording.
  return `c2:${unit === "lbs" ? "lbs:" : ""}${fnv1a32(JSON.stringify(summary))}`;
}

export function productSwapsCacheKey(body: ProductSwapsRequest): string {
  const { product, profile } = body;
  return `s:${fnv1a32(
    JSON.stringify({
      n: normalizeName(product.name),
      l: Boolean(product.liquid),
      p: product.per100g,
      i: normalizeName(product.ingredientsText ?? ""),
      g: profile.goal ?? "",
      d: profile.diet ?? "",
      c: [...(profile.conditions ?? [])].sort(),
      a: [...(profile.allergies ?? [])].sort(),
    }),
  )}`;
}

export function planConstraintsCacheKey(body: ParsePlanConstraintsRequest): string {
  return `pc:${fnv1a32(`${normalizeName(body.note)}|${body.isIndianRegion ?? true ? "1" : "0"}`)}`;
}

export function workoutConstraintsCacheKey(body: ParseWorkoutConstraintsRequest): string {
  return `wc:${fnv1a32(`${normalizeName(body.note)}|${normalizeName(body.currentExercise ?? "")}`)}`;
}

export function voiceWorkoutCacheKey(body: VoiceWorkoutParseRequest): string {
  return `vw:${fnv1a32(
    JSON.stringify({
      t: normalizeName(body.transcript),
      a: (body.alternatives ?? []).map(normalizeName),
      u: body.preferred_unit,
      r: body.recent_exercises ?? [],
      al: body.exercise_aliases ?? {},
    }),
  )}`;
}

export function cravingRecipeCacheKey(body: RecipeCravingRequest): string {
  const calBucket = body.targetCalories && body.targetCalories > 0 ? Math.round(body.targetCalories / 25) * 25 : 0;
  // crv2: the dish asked for at a normal serving, not a stand-in.
  return `crv2:${fnv1a32(
    JSON.stringify({
      p: normalizeName(body.prompt),
      m: body.mealType ?? "",
      c: calBucket,
      b: body.maxBudgetInr ? Math.round(body.maxBudgetInr) : 0,
      d: body.dietaryPreference ?? "",
      a: [...(body.allergies ?? [])].sort(),
      ap: [...(body.appliances ?? [])].sort(),
    }),
  )}`;
}

export function importRecipeCacheKey(body: RecipeImportUrlRequest): string {
  return `imp:${fnv1a32(
    JSON.stringify({
      u: (body.url ?? "").trim(),
      r: normalizeName(body.rawText ?? ""),
      c: body.targetCalories ? Math.round(body.targetCalories) : 0,
      d: body.dietaryPreference ?? "",
      a: [...(body.allergies ?? [])].sort(),
      ap: [...(body.appliances ?? [])].sort(),
    }),
  )}`;
}

export function mealRecipeFlightKey(request: MealRecipeRequest): string {
  return `recipe:${fnv1a32(JSON.stringify(request))}`;
}

export function batchPrepFlightKey(request: BatchPrepRequest): string {
  return `batch:${fnv1a32(JSON.stringify(request))}`;
}

export function workoutProgressionCacheKey(request: WorkoutProgressionRequest): string {
  const { nowMs: _nowMs, ...stable } = request;
  return `wp:${fnv1a32(JSON.stringify(stable))}`;
}

export function mealFeasibilityCacheKey(request: MealPlanRequest): string {
  return `mf:${fnv1a32(JSON.stringify(request))}`;
}

export function productCheckCacheKey(request: ProductCheckRequest): string {
  return `pc:${productSwapsCacheKey(request)}:${request.includeAiSwaps !== false ? "ai" : "det"}`;
}

export function canCacheProductCheck(res: ProductCheckResponse, includeAiSwaps = true): boolean {
  if (res.verdict.level === "good") return true;
  if (!includeAiSwaps) return res.swaps.length > 0;
  return res.generatedByModel && res.swaps.length > 0;
}

export function checkInRecalibrateCacheKey(request: CheckInRecalibrateRequest, dayBucket: number): string {
  const { now: _now, ...stable } = request;
  return `cr:${dayBucket}:${fnv1a32(JSON.stringify(stable))}`;
}

export function canCacheCheckInNarrative(res: CheckInNarrateResponse): boolean {
  return res.generatedByModel && res.narrative.trim().length > 0;
}

export function canCacheProductSwaps(res: ProductSwapsResponse): boolean {
  return res.generatedByModel && res.swaps.length > 0;
}

export function canCachePlanConstraints(res: ParsePlanConstraintsResponse): boolean {
  return res.generatedByModel;
}

export function canCacheWorkoutConstraints(res: ParseWorkoutConstraintsResponse): boolean {
  return res.generatedByModel;
}

export function canCacheVoiceWorkout(res: VoiceWorkoutParseResponse): boolean {
  return res.generatedByModel && res.exercises.length > 0;
}

export function canCacheCatalogRecipe(res: RecipeCatalogResponse): boolean {
  return res.generatedByModel && res.recipe.ingredients.length > 0;
}
