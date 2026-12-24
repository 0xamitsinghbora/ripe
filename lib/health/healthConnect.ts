import * as Application from "expo-application";
import { AppState, Platform } from "react-native";
import type { Permission } from "react-native-health-connect";
import { readJson, storage, useStoredJson, writeJson } from "@/lib/storage/mmkv";
import { DAY_MS, HOUR_MS, round1 } from "@/shared/math";
import { addWeighIns, getWeighIns } from "@/lib/db/repositories/bodyweightRepository";
import { dayKeyFromDate, getDailyInput, upsertHealthConnectDay } from "@/lib/db/repositories/dailyInputsRepository";
import { getAllMeals } from "@/lib/db/repositories/mealRepository";
import type { Meal, MealType } from "@/shared/domain";
import { trackEvent } from "@/lib/analytics";
import logError from "@/lib/utils/logError";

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
const OUR_PACKAGE = Application.applicationId ?? "com.ripe.app";
/** How far back meals are written and weights imported on first connect. */
const BACKFILL_DAYS = 30;
const DEBOUNCE_MS = 3000;
const SDK_AVAILABLE = 3;

type HealthState = {
  connected: boolean;
  /** Last weight import; later imports start here. */
  weightsImportedUntil?: number;
  /** Last daily steps/sleep history import; later imports start here. */
  dailyImportedUntil?: number;
  /** Health Connect record ids already imported, so none is added twice. */
  importedWeightIds?: string[];
  /** Kinds the user switched off here, though Health Connect may still allow them. */
  off?: HealthKind[];
};

/** What each switch on the Health screen covers. */
export type HealthKind = "steps" | "sleep" | "workouts" | "weight" | "meals";

type HealthToday = {
  /** Local midnight these numbers belong to. */
  day: number;
  steps: number;
  activeKcal: number;
  workoutMinutes: number;
  sleepHours?: number;
  updatedAt: number;
};

const PERMISSIONS: Permission[] = [
  { accessType: "read", recordType: "Steps" },
  { accessType: "read", recordType: "SleepSession" },
  { accessType: "read", recordType: "ActiveCaloriesBurned" },
  { accessType: "read", recordType: "ExerciseSession" },
  { accessType: "read", recordType: "Weight" },
  { accessType: "write", recordType: "Nutrition" },
];

const KIND_PERMISSIONS: Record<HealthKind, Permission[]> = {
  steps: [
    { accessType: "read", recordType: "Steps" },
    { accessType: "read", recordType: "ActiveCaloriesBurned" },
  ],
  sleep: [{ accessType: "read", recordType: "SleepSession" }],
  workouts: [{ accessType: "read", recordType: "ExerciseSession" }],
  weight: [{ accessType: "read", recordType: "Weight" }],
  meals: [{ accessType: "write", recordType: "Nutrition" }],
};

type HC = typeof import("react-native-health-connect");
let module: HC | null = null;
function hc(): HC {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  module ??= require("react-native-health-connect") as HC;
  return module;
}

export const isHealthSupported = Platform.OS === "android";

function getHealthState(): HealthState {
  return readJson<HealthState>(STATE_KEY, { connected: false });
}

function setHealthState(patch: Partial<HealthState>): void {
  writeJson(STATE_KEY, { ...getHealthState(), ...patch });
}

const NOT_CONNECTED: HealthState = { connected: false };

export function useHealthState(): HealthState {
  return useStoredJson(STATE_KEY, NOT_CONNECTED)[0];
}

const NO_TODAY: HealthToday | null = null;

/** Today's activity as last read; null before the first read, or when it's from another day. */
export function useHealthToday(): HealthToday | null {
  const [today] = useStoredJson<HealthToday | null>(TODAY_KEY, NO_TODAY);
  return today?.day === new Date().setHours(0, 0, 0, 0) ? today : null;
}

// --- Connecting -----------------------------------------------------------------

type ConnectResult =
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
  if (!isHealthSupported) {
    trackEvent("health_connect_attempted", { result: "unavailable" });
    return "unavailable";
  }
  try {
    const blocked = await init();
    if (blocked) {
      trackEvent("health_connect_attempted", { result: blocked });
      return blocked;
    }
    const granted = await hc().requestPermission(PERMISSIONS);
    if (granted.length === 0) {
      trackEvent("health_connect_attempted", { result: "denied" });
      return "denied";
    }
    setHealthState({ connected: true });
    trackEvent("health_connect_attempted", { result: "connected" });
    trackEvent("health_connect_connected", { platform: Platform.OS });
    void syncHealth();
    return "connected";
  } catch (error) {
    logError("connectHealth error", error);
    trackEvent("health_connect_attempted", { result: "unavailable" });
    return "unavailable";
  }
}

export function disconnectHealth(): void {
  setHealthState({ connected: false });
  storage.delete(TODAY_KEY);
  trackEvent("health_connect_disconnected", {});
  if (!isHealthSupported) return;
  void hc()
    .revokeAllPermissions()
    .catch(() => undefined);
}

/** Opens Health Connect so the user can review or change permissions. */
export function openHealthSettings(): void {
  if (isHealthSupported) hc().openHealthConnectSettings();
}

const permissionKey = (p: { accessType: string; recordType: string }) => `${p.accessType}:${p.recordType}`;

/** Permissions both Health Connect and the user's switches allow. */
async function granted(): Promise<Set<string>> {
  const list = await hc().getGrantedPermissions();
  const off = new Set((getHealthState().off ?? []).flatMap((kind) => KIND_PERMISSIONS[kind].map(permissionKey)));
  return new Set(list.map(permissionKey).filter((key) => !off.has(key)));
}

/** The kinds that are really shared now, for the switches. */
export async function sharedHealthKinds(): Promise<HealthKind[]> {
  if (!isHealthSupported || !getHealthState().connected) return [];
  try {
    if (await init()) return [];
    const can = await granted();
    return (Object.keys(KIND_PERMISSIONS) as HealthKind[]).filter((kind) =>
      KIND_PERMISSIONS[kind].some((p) => can.has(permissionKey(p))),
    );
  } catch (error) {
    logError("sharedHealthKinds error", error);
    return [];
  }
}

/** Switches one kind on or off. On asks Health Connect if it has to; false when that was refused. */
export async function setHealthKind(kind: HealthKind, on: boolean): Promise<boolean> {
  const others = (getHealthState().off ?? []).filter((k) => k !== kind);
  if (!on) {
    setHealthState({ off: [...others, kind] });
    return true;
  }
  try {
    if (await init()) return false;
    const list = new Set((await hc().getGrantedPermissions()).map(permissionKey));
    const wanted = KIND_PERMISSIONS[kind];
    if (!wanted.some((p) => list.has(permissionKey(p)))) {
      const now = new Set((await hc().requestPermission(wanted)).map(permissionKey));
      if (!wanted.some((p) => now.has(permissionKey(p)))) return false;
    }
    setHealthState({ off: others });
    void syncHealth();
    return true;
  } catch (error) {
    logError("setHealthKind error", error);
    return false;
  }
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
  writeJson(TODAY_KEY, today);
  if (can.has("read:Steps")) {
    upsertHealthConnectDay(dayKeyFromDate(day), { steps: today.steps });
  }
}

/**
 * Persists daily steps and sleep history from Health Connect (wearable or phone)
 * into monthly `daily_inputs_YYYY-MM` buckets. Manual edits always win.
 */
async function importDailyHistory(can: Set<string>): Promise<void> {
  const canSteps = can.has("read:Steps");
  const canSleep = can.has("read:SleepSession");
  if (!canSteps && !canSleep) return;

  const api = hc();
  const state = getHealthState();
  const now = Date.now();
  // Always re-read at least the last 2 days so overnight sleep & late syncs settle.
  const twoDaysAgo = new Date();
  twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
  twoDaysAgo.setHours(0, 0, 0, 0);
  const since = Math.min(state.dailyImportedUntil ?? now - BACKFILL_DAYS * DAY_MS, twoDaysAgo.getTime());

  const byDay = new Map<string, { steps?: number; sleepHours?: number }>();
  const ensure = (dayKey: string) => {
    let entry = byDay.get(dayKey);
    if (!entry) {
      entry = {};
      byDay.set(dayKey, entry);
    }
    return entry;
  };

  if (canSteps) {
    const start = new Date(since);
    start.setHours(0, 0, 0, 0);
    const { records } = await api.readRecords("Steps", {
      timeRangeFilter: {
        operator: "between",
        startTime: start.toISOString(),
        endTime: new Date(now).toISOString(),
      },
    });
    for (const r of records) {
      const key = dayKeyFromDate(new Date(r.endTime));
      const entry = ensure(key);
      entry.steps = (entry.steps ?? 0) + r.count;
    }
  }

  if (canSleep) {
    const { records } = await api.readRecords("SleepSession", {
      timeRangeFilter: {
        operator: "between",
        startTime: new Date(since).toISOString(),
        endTime: new Date(now).toISOString(),
      },
    });
    for (const r of records) {
      const startMs = new Date(r.startTime).getTime();
      const endMs = new Date(r.endTime).getTime();
      const hours = (endMs - startMs) / HOUR_MS;
      if (!Number.isFinite(hours) || hours <= 0 || hours > 24) continue;
      // Assign sleep to the wake-up local day (`endTime`).
      const key = dayKeyFromDate(endMs);
      const entry = ensure(key);
      entry.sleepHours = (entry.sleepHours ?? 0) + hours;
    }
  }

  let changedSteps = false;
  let changedSleep = false;
  for (const [dayKey, patch] of byDay) {
    const before = getDailyInput(dayKey);
    const after = upsertHealthConnectDay(
      dayKey,
      {
        ...(patch.steps !== undefined ? { steps: Math.round(patch.steps) } : {}),
        ...(patch.sleepHours !== undefined ? { sleepHours: round1(patch.sleepHours) } : {}),
      },
      now,
    );
    if (before?.steps !== after.steps) changedSteps = true;
    if (before?.sleepHours !== after.sleepHours) changedSleep = true;
  }
  if (changedSteps || changedSleep) {
    trackEvent("daily_input_logged", {
      source: "health_connect",
      has_steps: changedSteps,
      has_sleep: changedSleep,
      has_stress: false,
    });
  }

  const todayKey = dayKeyFromDate(now);
  const todaySleep = byDay.get(todayKey)?.sleepHours;
  if (todaySleep !== undefined) {
    const prev = readJson<HealthToday | null>(TODAY_KEY, null);
    if (prev?.day === new Date().setHours(0, 0, 0, 0)) {
      writeJson(TODAY_KEY, { ...prev, sleepHours: round1(todaySleep) });
    }
  }

  setHealthState({ dailyImportedUntil: now });
}

/** Imports weigh-ins made by other apps since the last import. */
async function importWeights(): Promise<void> {
  const state = getHealthState();
  const now = Date.now();
  const since =
    state.weightsImportedUntil ?? now - BACKFILL_DAYS * DAY_MS;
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

  const known = getWeighIns();
  const added: { at: number; kg: number }[] = [];
  for (const r of fresh) {
    const kg = round1(r.weight.inKilograms);
    const at = new Date(r.time).getTime();
    // The user may have typed the same weigh-in by hand.
    const duplicate = [...known, ...added].some(
      (w) => Math.abs(w.at - at) < 6 * HOUR_MS && Math.abs(w.kg - kg) < 0.15,
    );
    if (!duplicate && kg > 0) added.push({ at, kg });
    seen.add(r.id);
  }
  addWeighIns(added);
  if (added.length > 0) {
    trackEvent("bodyweight_logged", { unit: "kg", source: "health_connect", count: added.length });
  }
  // Keep the id list bounded; older ids are outside any future read window.
  setHealthState({
    weightsImportedUntil: now,
    importedWeightIds: [...seen].slice(-500),
  });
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
  const since = Date.now() - BACKFILL_DAYS * DAY_MS;
  // getAllMeals leaves deleted meals out: check against ALL live meals so records
  // older than BACKFILL_DAYS aren't accidentally deleted from Health Connect on Day 31+.
  const allMeals = getAllMeals();
  const allLiveIds = new Set(
    allMeals.filter((m) => m.status === "done" && m.totalMacros).map((m) => m.id),
  );
  const live = new Map(
    allMeals.flatMap((m) =>
      m.createdAt >= since && m.status === "done" && m.totalMacros
        ? [[m.id, { ...m, totalMacros: m.totalMacros }] as const]
        : [],
    ),
  );

  const changed = [...live.values()].filter(
    (m) => written.get(m.id) !== m.updatedAt,
  );
  const removed = [...written.keys()].filter((id) => !allLiveIds.has(id));

  if (changed.length > 0) {
    await api.insertRecords(
      changed.map(nutritionRecord),
    );
    for (const m of changed) written.set(m.id, m.updatedAt);
  }
  if (removed.length > 0) {
    await api.deleteRecordsByUuids("Nutrition", [], removed);
    for (const id of removed) written.delete(id);
  }
  writeJson(WRITTEN_KEY, Object.fromEntries(written));
}

// --- Running -------------------------------------------------------------------

/** "off": not connected, or access was taken away in Health Connect. */
export type HealthSyncResult = "synced" | "failed" | "off";

let syncing: Promise<HealthSyncResult> = Promise.resolve("off");

/** Reads today's activity and new weigh-ins, and writes changed meals. */
export function syncHealth(): Promise<HealthSyncResult> {
  syncing = syncing.then(doSync, doSync);
  return syncing;
}

async function doSync(): Promise<HealthSyncResult> {
  if (!isHealthSupported || !getHealthState().connected) return "off";
  try {
    if (await init()) return "failed";
    const can = await granted();
    if ((await hc().getGrantedPermissions()).length === 0) {
      // Revoked from Health Connect's own settings.
      setHealthState({ connected: false });
      return "off";
    }
    await readToday(can);
    await importDailyHistory(can);
    if (can.has("read:Weight")) await importWeights();
    if (can.has("write:Nutrition")) await writeMeals();
    return "synced";
  } catch (error) {
    logError("syncHealth error", error);
    return "failed";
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
