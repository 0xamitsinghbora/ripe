import { AppState, Platform } from "react-native";
import { useMMKVString } from "react-native-mmkv";
import { useMemo } from "react";
import { v4 as uuid } from "uuid";
import type { Permission } from "react-native-health-connect";
import { storage } from "@/lib/storage/mmkv";
import { workoutConfig } from "@/config/workoutConfig";
import { getAllMeals } from "@/lib/db/repositories/mealRepository";
import type { Meal, MealType } from "@/lib/db/types";
import { reportError, track } from "@/lib/analytics";

/**
 * Health Connect (Android): reads steps, active energy, workouts and weight,
 * and writes each logged meal as a nutrition record.
 *
 * - Weigh-ins from other apps and scales are imported into the bodyweight
 *   log, so the weekly plan check-in can use them.
 * - Today's steps, active calories and workout minutes are cached under
 *   `health_today` for the Home card and the widget.
 * - Meals are written with the meal id as `clientRecordId`, so editing a meal
 *   replaces its record and deleting it removes it.
 *
 * Everything here is a no-op off Android or until the user connects. The
 * native module is loaded lazily so iOS and Expo Go never touch it.
 */

const STATE_KEY = "health_connect";
const TODAY_KEY = "health_today";
/** mealId -> updatedAt of the version written to Health Connect. */
const WRITTEN_KEY = "health_written_meals";
const OUR_PACKAGE = "com.ripe.app";
/** How far back meals are written and weights imported on first connect. */
const BACKFILL_DAYS = 30;
const DEBOUNCE_MS = 3000;
const SDK_AVAILABLE = 3;

export type HealthState = {
  connected: boolean;
  /** Last weight import; later imports start here. */
  weightsImportedUntil?: number;
  /** Health Connect record ids already imported, so none is added twice. */
  importedWeightIds?: string[];
};

export type HealthToday = {
  /** Local midnight these numbers belong to. */
  day: number;
  steps: number;
  activeKcal: number;
  workoutMinutes: number;
  updatedAt: number;
};

const PERMISSIONS: Permission[] = [
  { accessType: "read", recordType: "Steps" },
  { accessType: "read", recordType: "ActiveCaloriesBurned" },
  { accessType: "read", recordType: "ExerciseSession" },
  { accessType: "read", recordType: "Weight" },
  { accessType: "write", recordType: "Nutrition" },
];

type HC = typeof import("react-native-health-connect");
let module: HC | null = null;
function hc(): HC {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  module ??= require("react-native-health-connect") as HC;
  return module;
}

export const isHealthSupported = Platform.OS === "android";

function readJson<T>(key: string, fallback: T): T {
  const raw = storage.getString(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getHealthState(): HealthState {
  return readJson<HealthState>(STATE_KEY, { connected: false });
}

function setHealthState(patch: Partial<HealthState>): void {
  storage.set(STATE_KEY, JSON.stringify({ ...getHealthState(), ...patch }));
}

export function useHealthState(): HealthState {
  const [raw] = useMMKVString(STATE_KEY, storage);
  return useMemo(
    () => (raw ? (JSON.parse(raw) as HealthState) : { connected: false }),
    [raw],
  );
}

/** Today's activity, or null when not connected or not read yet today. */
export function useHealthToday(): HealthToday | null {
  const [raw] = useMMKVString(TODAY_KEY, storage);
  return useMemo(() => {
    if (!raw) return null;
    const today = JSON.parse(raw) as HealthToday;
    return today.day === new Date().setHours(0, 0, 0, 0) ? today : null;
  }, [raw]);
}

export function getHealthToday(): HealthToday | null {
  const today = readJson<HealthToday | null>(TODAY_KEY, null);
  return today?.day === new Date().setHours(0, 0, 0, 0) ? today : null;
}

// --- Connecting -----------------------------------------------------------------

export type ConnectResult =
  | "connected"
  | "denied"
  | "unavailable"
  | "needs_update";

async function init(): Promise<ConnectResult | null> {
  const api = hc();
  const status = await api.getSdkStatus();
  if (status !== SDK_AVAILABLE) {
    // 2 = provider needs installing or updating from the Play Store.
    return status === 2 ? "needs_update" : "unavailable";
  }
  return (await api.initialize()) ? null : "unavailable";
}

export async function connectHealth(): Promise<ConnectResult> {
  if (!isHealthSupported) return "unavailable";
  try {
    const blocked = await init();
    if (blocked) return blocked;
    const granted = await hc().requestPermission(PERMISSIONS);
    if (granted.length === 0) return "denied";
    setHealthState({ connected: true });
    track("health_connect_connected", { granted_count: granted.length });
    void syncHealth();
    return "connected";
  } catch (error) {
    reportError(error, "connectHealth");
    return "unavailable";
  }
}

export function disconnectHealth(): void {
  setHealthState({ connected: false });
  storage.delete(TODAY_KEY);
  track("health_connect_disconnected");
  if (!isHealthSupported) return;
  void hc()
    .revokeAllPermissions()
    .catch(() => undefined);
}

/** Opens Health Connect so the user can review or change permissions. */
export function openHealthSettings(): void {
  if (isHealthSupported) hc().openHealthConnectSettings();
}

async function granted(): Promise<Set<string>> {
  const list = await hc().getGrantedPermissions();
  return new Set(list.map((p) => `${p.accessType}:${p.recordType}`));
}

// --- Reading ---------------------------------------------------------------------

async function readToday(can: Set<string>): Promise<void> {
  const api = hc();
  const day = new Date().setHours(0, 0, 0, 0);
  const timeRangeFilter = {
    operator: "between" as const,
    startTime: new Date(day).toISOString(),
    endTime: new Date().toISOString(),
  };
  const [steps, active, sessions] = await Promise.all([
    can.has("read:Steps")
      ? api.aggregateRecord({ recordType: "Steps", timeRangeFilter })
      : null,
    can.has("read:ActiveCaloriesBurned")
      ? api.aggregateRecord({
          recordType: "ActiveCaloriesBurned",
          timeRangeFilter,
        })
      : null,
    can.has("read:ExerciseSession")
      ? api.aggregateRecord({ recordType: "ExerciseSession", timeRangeFilter })
      : null,
  ]);
  const today: HealthToday = {
    day,
    steps: steps?.COUNT_TOTAL ?? 0,
    activeKcal: Math.round(active?.ACTIVE_CALORIES_TOTAL.inKilocalories ?? 0),
    workoutMinutes: Math.round(
      (sessions?.EXERCISE_DURATION_TOTAL.inSeconds ?? 0) / 60,
    ),
    updatedAt: Date.now(),
  };
  storage.set(TODAY_KEY, JSON.stringify(today));
}

/** Imports weigh-ins made by other apps since the last import. */
async function importWeights(): Promise<void> {
  const state = getHealthState();
  const now = Date.now();
  const since =
    state.weightsImportedUntil ?? now - BACKFILL_DAYS * 24 * 60 * 60 * 1000;
  const { records } = await hc().readRecords("Weight", {
    timeRangeFilter: {
      operator: "between",
      startTime: new Date(since).toISOString(),
      endTime: new Date(now).toISOString(),
    },
  });
  const seen = new Set(state.importedWeightIds ?? []);
  const fresh = records.flatMap((r) => {
    const id = r.metadata?.id;
    return id && r.metadata?.dataOrigin !== OUR_PACKAGE && !seen.has(id)
      ? [{ ...r, id }]
      : [];
  });

  if (fresh.length > 0) {
    type Doc = {
      bodyweightLogs?: {
        id: string;
        date: string;
        bodyweight: number;
        unit?: "kg" | "lbs";
      }[];
    };
    const doc = readJson<Doc & Record<string, unknown>>(
      workoutConfig.storageKey,
      {},
    );
    const logs = doc.bodyweightLogs ?? [];
    for (const r of fresh) {
      const kg = Math.round(r.weight.inKilograms * 10) / 10;
      const at = new Date(r.time).getTime();
      // The user may have typed the same weigh-in by hand.
      const duplicate = logs.some(
        (l) =>
          Math.abs(new Date(l.date).getTime() - at) < 6 * 60 * 60 * 1000 &&
          Math.abs(toKg(l) - kg) < 0.15,
      );
      if (!duplicate && kg > 0)
        logs.push({
          id: uuid(),
          date: new Date(at).toISOString(),
          bodyweight: kg,
          unit: "kg",
        });
      seen.add(r.id);
    }
    storage.set(
      workoutConfig.storageKey,
      JSON.stringify({ ...doc, bodyweightLogs: logs }),
    );
  }
  // Keep the id list bounded; older ids are outside any future read window.
  setHealthState({
    weightsImportedUntil: now,
    importedWeightIds: [...seen].slice(-500),
  });
}

function toKg(log: { bodyweight: number; unit?: "kg" | "lbs" }): number {
  return log.unit === "lbs" ? log.bodyweight * 0.45359237 : log.bodyweight;
}

// --- Writing -------------------------------------------------------------------

const MEAL_TYPES: Partial<Record<MealType, number>> = {
  breakfast: 1,
  lunch: 2,
  dinner: 3,
  snack: 4,
  pre_workout: 4,
  post_workout: 4,
};

function nutritionRecord(
  meal: Meal & { totalMacros: NonNullable<Meal["totalMacros"]> },
) {
  const m = meal.totalMacros;
  const n = meal.totalNutrients;
  const g = (value: number | undefined) => ({
    value: Math.max(0, value ?? 0),
    unit: "grams" as const,
  });
  const start = new Date(meal.createdAt);
  return {
    recordType: "Nutrition" as const,
    startTime: start.toISOString(),
    // Health Connect wants an interval; a meal takes about a quarter hour.
    endTime: new Date(meal.createdAt + 15 * 60 * 1000).toISOString(),
    name: meal.name,
    mealType: (meal.mealType && MEAL_TYPES[meal.mealType]) ?? 0,
    energy: { value: Math.max(0, m.calories), unit: "kilocalories" as const },
    protein: g(m.protein),
    totalCarbohydrate: g(m.carbs),
    totalFat: g(m.fat),
    ...(n
      ? {
          dietaryFiber: g(n.carbs.fiber),
          sugar: g(n.carbs.sugar),
          saturatedFat: g(n.fats.saturated),
          // Stored in milligrams.
          sodium: g(n.minerals.sodium / 1000),
        }
      : {}),
    metadata: { clientRecordId: meal.id, clientRecordVersion: meal.updatedAt },
  };
}

/** Writes new and edited meals, and removes deleted ones. */
async function writeMeals(): Promise<void> {
  const api = hc();
  const written = new Map(
    Object.entries(readJson<Record<string, number>>(WRITTEN_KEY, {})),
  );
  const since = Date.now() - BACKFILL_DAYS * 24 * 60 * 60 * 1000;
  // getAllMeals leaves deleted meals out: anything written but missing is gone.
  const meals = getAllMeals().filter((m) => m.createdAt >= since);
  const live = new Map(
    meals.flatMap((m) =>
      m.status === "done" && m.totalMacros
        ? [[m.id, { ...m, totalMacros: m.totalMacros }] as const]
        : [],
    ),
  );

  const changed = [...live.values()].filter(
    (m) => written.get(m.id) !== m.updatedAt,
  );
  const removed = [...written.keys()].filter((id) => !live.has(id));

  if (changed.length > 0) {
    await api.insertRecords(
      changed.map(nutritionRecord) as Parameters<HC["insertRecords"]>[0],
    );
    for (const m of changed) written.set(m.id, m.updatedAt);
  }
  if (removed.length > 0) {
    await api.deleteRecordsByUuids("Nutrition", [], removed);
    for (const id of removed) written.delete(id);
  }
  storage.set(WRITTEN_KEY, JSON.stringify(Object.fromEntries(written)));
}

// --- Running -------------------------------------------------------------------

let syncing: Promise<void> = Promise.resolve();

/** Reads today's activity and new weigh-ins, and writes changed meals. */
export function syncHealth(): Promise<void> {
  syncing = syncing.then(doSync, doSync);
  return syncing;
}

async function doSync(): Promise<void> {
  if (!isHealthSupported || !getHealthState().connected) return;
  try {
    if (await init()) return;
    const can = await granted();
    if (can.size === 0) {
      // Revoked from Health Connect's own settings.
      setHealthState({ connected: false });
      return;
    }
    await readToday(can);
    if (can.has("read:Weight")) await importWeights();
    if (can.has("write:Nutrition")) await writeMeals();
  } catch (error) {
    reportError(error, "syncHealth");
  }
}

let started = false;

export function startHealth(): () => void {
  if (!isHealthSupported || started) return () => undefined;
  started = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const keys = storage.addOnValueChangedListener((key) => {
    if (key !== "meals" || !getHealthState().connected) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void syncHealth(), DEBOUNCE_MS);
  });
  const appState = AppState.addEventListener("change", (state) => {
    if (state === "active") void syncHealth();
  });
  void syncHealth();
  return () => {
    started = false;
    if (timer) clearTimeout(timer);
    keys.remove();
    appState.remove();
  };
}
