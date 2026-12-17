import type { SyncStatePayload, SyncStateResponse } from "@/shared/api";
import { CURRENT_MMKV_SCHEMA_VERSION, type StorageLike } from "../storage/migrations";

function readJsonSafe(store: StorageLike, key: string): unknown {
  const raw = store.getString(key);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

export function buildSyncPayload(store: StorageLike): SyncStatePayload {
  const profile = readJsonSafe(store, "profile");
  const meals = readJsonSafe(store, "meals");
  const mealItems = readJsonSafe(store, "meal_items");
  const weighIns = readJsonSafe(store, "weigh_ins");
  const mealPlan = readJsonSafe(store, "active_meal_plan");
  const workoutPlan = readJsonSafe(store, "active_workout_plan");

  const firstDay = store.getString("first_day_of_week_preference");
  const timeFormat = store.getString("time_format_preference");

  return {
    ...(profile !== undefined ? { profile } : {}),
    ...(meals !== undefined || mealItems !== undefined
      ? { mealLogs: { meals: meals ?? [], mealItems: mealItems ?? [] } }
      : {}),
    ...(weighIns !== undefined ? { bodyweightLogs: weighIns } : {}),
    ...(mealPlan !== undefined ? { mealPlan } : {}),
    ...(workoutPlan !== undefined ? { workoutPlan } : {}),
    settings: {
      ...(firstDay ? { firstDayOfWeek: firstDay } : {}),
      ...(timeFormat ? { timeFormat } : {}),
    },
    schemaVersion: CURRENT_MMKV_SCHEMA_VERSION,
  };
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
    const ml = remote.mealLogs as { meals?: unknown; mealItems?: unknown };
    if (Array.isArray(ml.meals)) store.set("meals", JSON.stringify(ml.meals));
    if (Array.isArray(ml.mealItems)) store.set("meal_items", JSON.stringify(ml.mealItems));
  }
  if (remote.bodyweightLogs !== undefined) {
    store.set("weigh_ins", JSON.stringify(remote.bodyweightLogs));
  }
  if (remote.mealPlan !== undefined) {
    store.set("active_meal_plan", JSON.stringify(remote.mealPlan));
  }
  if (remote.workoutPlan !== undefined) {
    store.set("active_workout_plan", JSON.stringify(remote.workoutPlan));
  }
  if (remote.settings && typeof remote.settings === "object") {
    const s = remote.settings as { firstDayOfWeek?: string; timeFormat?: string };
    if (s.firstDayOfWeek) store.set("first_day_of_week_preference", s.firstDayOfWeek);
    if (s.timeFormat) store.set("time_format_preference", s.timeFormat);
  }
}
