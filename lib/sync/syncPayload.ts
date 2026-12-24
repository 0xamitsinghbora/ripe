import type { SyncStatePayload, SyncStateResponse } from "@/shared/api";
import { fnv1a32 } from "@/shared/math";
import { API_CACHE_BUCKETS, LAST_RECALIBRATE_KEY } from "../api/responseCache";
import type { StorageLike } from "../storage/types";

export const SYNC_SECTION_HASHES_KEY = "sync_section_hashes";
export const SYNC_OWNER_USER_ID_KEY = "sync_owner_user_id";
/** When this phone and the cloud last held the same data, epoch ms. */
export const SYNCED_AT_KEY = "cloud_synced_at";

export const SYNCED_STORAGE_KEYS = [
  "profile",
  "meals",
  "meal_items",
  "meal_nutrient_catalog",
  "workout_history",
  "workout_routines",
  "weigh_ins",
  "health_markers",
  "active_meal_plan",
  "active_workout_plan",
  "first_day_of_week_preference",
  "time_format_preference",
] as const;

const SKIN_SYNC_KEYS = [
  "skin_routine_logs_v1",
  "skin_owned_products_v1",
  "skin_reactions_v1",
  "skin_paused_actives_v1",
  "skin_profile_extras_v1",
] as const;

const USER_LOCAL_ONLY_KEYS = [
  "coach.thread",
  "workout_active_session",
  "recipes",
  "favourite_foods",
  "food_memory",
  "cycle_log",
  "hydration_quick_ml",
  "meal_recipes",
  "shopping_checked",
  "day_targets",
  "skipped_days",
  "moments_seen",
  "milestones_shown",
  "meal_prep_ticks",
  "travel_home_meal_backup",
  "travel_home_workout_backup",
  ...SKIN_SYNC_KEYS,
  "skin_local_timeline_v1",
  "pricing.entitlement_cache",
  "pricing.local_ai_usage",
  LAST_RECALIBRATE_KEY,
  ...Object.values(API_CACHE_BUCKETS),
] as const;

const USER_LOCAL_KEY_PREFIXES = ["plan_log_", "hydration_log_", "daily_inputs_"] as const;

export type SignInSyncAction =
  | "restore"
  | "backup"
  | "switch_and_restore"
  | "skip_foreign_local";

export function readSyncOwnerUserId(store: StorageLike): string | undefined {
  const val = store.getString(SYNC_OWNER_USER_ID_KEY)?.trim();
  return val || undefined;
}

export function writeSyncOwnerUserId(store: StorageLike, userId: string): void {
  store.set(SYNC_OWNER_USER_ID_KEY, userId);
}

export function clearSyncMetadata(store: StorageLike): void {
  store.delete(SYNC_SECTION_HASHES_KEY);
  store.delete(SYNC_OWNER_USER_ID_KEY);
  store.delete(SYNCED_AT_KEY);
}

export function clearSyncedUserData(
  store: StorageLike & { getAllKeys?: () => string[] },
): void {
  for (const key of SYNCED_STORAGE_KEYS) {
    store.delete(key);
  }
  for (const key of USER_LOCAL_ONLY_KEYS) {
    store.delete(key);
  }
  if (typeof store.getAllKeys === "function") {
    for (const key of store.getAllKeys()) {
      if (USER_LOCAL_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        store.delete(key);
      }
    }
  }
  store.delete(SYNC_SECTION_HASHES_KEY);
}

/**
 * Prevents a newly signed-in user on a shared device from overwriting their
 * own cloud backup with a previous signed-out user's local MMKV data.
 */
export function resolveSignInSyncAction(params: {
  localOnboarded: boolean;
  ownerUserId?: string;
  signingInUserId: string;
  hasRemoteBackup: boolean;
}): SignInSyncAction {
  const isDifferentOwner =
    Boolean(params.ownerUserId) && params.ownerUserId !== params.signingInUserId;
  if (isDifferentOwner) {
    return params.hasRemoteBackup ? "switch_and_restore" : "skip_foreign_local";
  }
  if (!params.localOnboarded && params.hasRemoteBackup) {
    return "restore";
  }
  return "backup";
}

const SYNC_SECTIONS = [
  "profile",
  "mealLogs",
  "workoutLogs",
  "bodyweightLogs",
  "mealPlan",
  "workoutPlan",
  "settings",
  "dailyInputs",
  "healthMarkers",
] as const;
type SyncSection = (typeof SYNC_SECTIONS)[number];

function readJsonSafe(store: StorageLike, key: string): unknown {
  const raw = store.getString(key);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

function readAllPrefixedJson(
  store: StorageLike & { getAllKeys?: () => string[] },
): {
  hydrationLogs?: Record<string, unknown>;
  planLogs?: Record<string, unknown>;
  dailyInputs?: Record<string, unknown>;
} {
  if (typeof store.getAllKeys !== "function") return {};
  const hydrationLogs: Record<string, unknown> = {};
  const planLogs: Record<string, unknown> = {};
  const dailyInputs: Record<string, unknown> = {};
  // Single key enumeration pass instead of scanning MMKV repeatedly per sync cycle.
  for (const key of store.getAllKeys()) {
    if (key.startsWith("hydration_log_")) {
      const value = readJsonSafe(store, key);
      if (value !== undefined) hydrationLogs[key] = value;
    } else if (key.startsWith("plan_log_")) {
      const value = readJsonSafe(store, key);
      if (value !== undefined) planLogs[key] = value;
    } else if (key.startsWith("daily_inputs_")) {
      const monthKey = key.slice("daily_inputs_".length);
      if (/^\d{4}-\d{2}$/.test(monthKey)) {
        const value = readJsonSafe(store, key);
        if (value !== undefined) dailyInputs[monthKey] = value;
      }
    }
  }
  const boundedMonths = Object.keys(dailyInputs).sort().slice(-36);
  const trimmedDailyInputs: Record<string, unknown> = {};
  for (const mk of boundedMonths) trimmedDailyInputs[mk] = dailyInputs[mk];
  return {
    ...(Object.keys(hydrationLogs).length > 0 ? { hydrationLogs } : {}),
    ...(Object.keys(planLogs).length > 0 ? { planLogs } : {}),
    ...(boundedMonths.length > 0 ? { dailyInputs: trimmedDailyInputs } : {}),
  };
}

export function buildSyncPayload(store: StorageLike & { getAllKeys?: () => string[] }): SyncStatePayload {
  const profile = readJsonSafe(store, "profile");
  const meals = readJsonSafe(store, "meals");
  const mealItems = readJsonSafe(store, "meal_items");
  const nutrientCatalog = readJsonSafe(store, "meal_nutrient_catalog");
  const workoutHistory = readJsonSafe(store, "workout_history");
  const workoutRoutines = readJsonSafe(store, "workout_routines");
  const weighIns = readJsonSafe(store, "weigh_ins");
  const healthMarkers = readJsonSafe(store, "health_markers");
  const mealPlan = readJsonSafe(store, "active_meal_plan");
  const workoutPlan = readJsonSafe(store, "active_workout_plan");
  const foodMemory = readJsonSafe(store, "food_memory");
  const skinRoutineLogs = readJsonSafe(store, "skin_routine_logs_v1");
  const skinOwnedProducts = readJsonSafe(store, "skin_owned_products_v1");
  const skinReactions = readJsonSafe(store, "skin_reactions_v1");
  const skinPausedActives = readJsonSafe(store, "skin_paused_actives_v1");
  const skinProfileExtras = readJsonSafe(store, "skin_profile_extras_v1");
  const { hydrationLogs, planLogs, dailyInputs } = readAllPrefixedJson(store);

  const firstDay = store.getString("first_day_of_week_preference");
  const timeFormat = store.getString("time_format_preference");

  return {
    ...(profile !== undefined ? { profile } : {}),
    ...(meals !== undefined || mealItems !== undefined
      ? {
          mealLogs: {
            meals: meals ?? [],
            mealItems: mealItems ?? [],
            ...(nutrientCatalog !== undefined ? { nutrientCatalog } : {}),
          },
        }
      : {}),
    ...(workoutHistory !== undefined || workoutRoutines !== undefined
      ? { workoutLogs: { history: workoutHistory ?? [], routines: workoutRoutines ?? [] } }
      : {}),
    ...(weighIns !== undefined ? { bodyweightLogs: weighIns } : {}),
    ...(healthMarkers !== undefined ? { healthMarkers } : {}),
    ...(dailyInputs !== undefined ? { dailyInputs } : {}),
    ...(mealPlan !== undefined ? { mealPlan } : {}),
    ...(workoutPlan !== undefined ? { workoutPlan } : {}),
    settings: {
      ...(firstDay ? { firstDayOfWeek: firstDay } : {}),
      ...(timeFormat ? { timeFormat } : {}),
      ...(foodMemory !== undefined ? { foodMemory } : {}),
      ...(skinRoutineLogs !== undefined ? { skinRoutineLogs } : {}),
      ...(skinOwnedProducts !== undefined ? { skinOwnedProducts } : {}),
      ...(skinReactions !== undefined ? { skinReactions } : {}),
      ...(skinPausedActives !== undefined ? { skinPausedActives } : {}),
      ...(skinProfileExtras !== undefined ? { skinProfileExtras } : {}),
      ...(hydrationLogs !== undefined ? { hydrationLogs } : {}),
      ...(planLogs !== undefined ? { planLogs } : {}),
    },
  };
}

function hashSyncSection(value: unknown): string {
  return fnv1a32(JSON.stringify(value ?? null)).toString(36);
}

// Per-store memo of raw section strings so unchanged multi-MB blobs skip JSON.parse/stringify/hash.
const rawSyncSnapshotCache = new WeakMap<
  StorageLike,
  { rawSignature: string; knownHashes: string; result: { payload: SyncStatePayload; hasChanges: boolean } }
>();

/** Records hashes of synced sections so unchanged JSONB blobs are skipped on future pushes. */
export function recordSyncedSectionHashes(store: StorageLike, synced: SyncStatePayload): void {
  const prev = (readJsonSafe(store, SYNC_SECTION_HASHES_KEY) ?? {}) as Partial<Record<SyncSection, string>>;
  const next: Partial<Record<SyncSection, string>> = { ...prev };
  for (const key of SYNC_SECTIONS) {
    if (synced[key] !== undefined) {
      next[key] = hashSyncSection(synced[key]);
    }
  }
  store.set(SYNC_SECTION_HASHES_KEY, JSON.stringify(next));
  rawSyncSnapshotCache.delete(store);
}

/**
 * Builds a minimal delta sync payload containing only sections whose content hash
 * changed since the last push or pull. Returns `hasChanges: false` when everything matches.
 */
export function buildDeltaSyncPayload(
  store: StorageLike & { getAllKeys?: () => string[] },
): { payload: SyncStatePayload; hasChanges: boolean } {
  const knownRaw = store.getString(SYNC_SECTION_HASHES_KEY) ?? "";
  // Fast path: hash only the raw key strings before parsing multi-MB arrays.
  const rawParts: string[] = [];
  for (const key of SYNCED_STORAGE_KEYS) {
    const raw = store.getString(key);
    rawParts.push(raw ? `${raw.length}:${fnv1a32(raw)}` : "0");
  }
  const foodMemoryRaw = store.getString("food_memory");
  rawParts.push(foodMemoryRaw ? `${foodMemoryRaw.length}:${fnv1a32(foodMemoryRaw)}` : "0");
  for (const skinKey of SKIN_SYNC_KEYS) {
    const raw = store.getString(skinKey);
    rawParts.push(raw ? `${raw.length}:${fnv1a32(raw)}` : "0");
  }
  if (typeof store.getAllKeys === "function") {
    let prefixHash = 2166136261;
    let prefixCount = 0;
    for (const key of store.getAllKeys()) {
      if (
        !key.startsWith("hydration_log_") &&
        !key.startsWith("plan_log_") &&
        !key.startsWith("daily_inputs_")
      ) {
        continue;
      }
      const val = store.getString(key) ?? "";
      prefixCount++;
      prefixHash = Math.imul(prefixHash ^ fnv1a32(`${key}:${val}`), 16777619) >>> 0;
    }
    rawParts.push(`p:${prefixCount}:${prefixHash}`);
  }
  const rawSignature = rawParts.join("|");
  const cached = rawSyncSnapshotCache.get(store);
  if (cached?.rawSignature === rawSignature && cached.knownHashes === knownRaw && !cached.result.hasChanges) {
    return cached.result;
  }

  const full = buildSyncPayload(store);
  const known = (readJsonSafe(store, SYNC_SECTION_HASHES_KEY) ?? {}) as Partial<Record<SyncSection, string>>;
  const delta: SyncStatePayload = {};
  let hasChanges = false;
  for (const key of SYNC_SECTIONS) {
    const val = full[key];
    if (val === undefined) continue;
    const h = hashSyncSection(val);
    if (known[key] !== h) {
      (delta as Record<string, unknown>)[key] = val;
      hasChanges = true;
    }
  }
  const result = { payload: delta, hasChanges };
  rawSyncSnapshotCache.set(store, { rawSignature, knownHashes: knownRaw, result });
  return result;
}

export function hasLocalProfileOnboarded(store: StorageLike): boolean {
  const profile = readJsonSafe(store, "profile") as { hasCompletedOnboarding?: boolean } | undefined;
  return Boolean(profile?.hasCompletedOnboarding);
}

export function applySyncPayload(store: StorageLike, remote: SyncStateResponse): void {
  if (remote.profile !== undefined) {
    store.set("profile", JSON.stringify(remote.profile));
  }
  if (remote.mealLogs && typeof remote.mealLogs === "object") {
    const ml = remote.mealLogs as { meals?: unknown; mealItems?: unknown; nutrientCatalog?: unknown };
    if (Array.isArray(ml.meals)) store.set("meals", JSON.stringify(ml.meals));
    if (Array.isArray(ml.mealItems)) store.set("meal_items", JSON.stringify(ml.mealItems));
    if (ml.nutrientCatalog && typeof ml.nutrientCatalog === "object") {
      store.set("meal_nutrient_catalog", JSON.stringify(ml.nutrientCatalog));
    }
  }
  if (remote.workoutLogs && typeof remote.workoutLogs === "object" && !Array.isArray(remote.workoutLogs)) {
    const wl = remote.workoutLogs as { history?: unknown; routines?: unknown };
    if (Array.isArray(wl.history)) store.set("workout_history", JSON.stringify(wl.history));
    if (Array.isArray(wl.routines)) store.set("workout_routines", JSON.stringify(wl.routines));
  }
  if (remote.bodyweightLogs !== undefined) {
    store.set("weigh_ins", JSON.stringify(remote.bodyweightLogs));
  }
  if (remote.healthMarkers !== undefined && Array.isArray(remote.healthMarkers)) {
    store.set("health_markers", JSON.stringify(remote.healthMarkers));
  }
  if (remote.dailyInputs && typeof remote.dailyInputs === "object" && !Array.isArray(remote.dailyInputs)) {
    for (const [monthKey, monthData] of Object.entries(remote.dailyInputs as Record<string, unknown>)) {
      if (/^\d{4}-\d{2}$/.test(monthKey) && monthData && typeof monthData === "object") {
        store.set(`daily_inputs_${monthKey}`, JSON.stringify(monthData));
      }
    }
  }
  if (remote.mealPlan !== undefined) {
    store.set("active_meal_plan", JSON.stringify(remote.mealPlan));
  }
  if (remote.workoutPlan !== undefined) {
    store.set("active_workout_plan", JSON.stringify(remote.workoutPlan));
  }
  if (remote.settings && typeof remote.settings === "object") {
    const s = remote.settings as {
      firstDayOfWeek?: string;
      timeFormat?: string;
      foodMemory?: unknown;
      skinRoutineLogs?: Record<string, unknown>;
      skinOwnedProducts?: unknown;
      skinReactions?: unknown;
      skinPausedActives?: unknown;
      skinProfileExtras?: unknown;
      hydrationLogs?: Record<string, unknown>;
      planLogs?: Record<string, unknown>;
    };
    if (s.firstDayOfWeek) store.set("first_day_of_week_preference", s.firstDayOfWeek);
    if (s.timeFormat) store.set("time_format_preference", s.timeFormat);
    if (s.foodMemory !== undefined) store.set("food_memory", JSON.stringify(s.foodMemory));
    if (s.skinRoutineLogs && typeof s.skinRoutineLogs === "object" && !Array.isArray(s.skinRoutineLogs)) {
      store.set("skin_routine_logs_v1", JSON.stringify(s.skinRoutineLogs));
    }
    if (Array.isArray(s.skinOwnedProducts)) {
      store.set("skin_owned_products_v1", JSON.stringify(s.skinOwnedProducts));
    }
    if (Array.isArray(s.skinReactions)) {
      store.set("skin_reactions_v1", JSON.stringify(s.skinReactions));
    }
    if (Array.isArray(s.skinPausedActives)) {
      store.set("skin_paused_actives_v1", JSON.stringify(s.skinPausedActives));
    }
    if (s.skinProfileExtras && typeof s.skinProfileExtras === "object" && !Array.isArray(s.skinProfileExtras)) {
      store.set("skin_profile_extras_v1", JSON.stringify(s.skinProfileExtras));
    }
    if (s.hydrationLogs && typeof s.hydrationLogs === "object") {
      for (const [k, v] of Object.entries(s.hydrationLogs)) {
        if (k.startsWith("hydration_log_") && v !== undefined) store.set(k, JSON.stringify(v));
      }
    }
    if (s.planLogs && typeof s.planLogs === "object") {
      for (const [k, v] of Object.entries(s.planLogs)) {
        if (k.startsWith("plan_log_") && v !== undefined) store.set(k, JSON.stringify(v));
      }
    }
  }
}
