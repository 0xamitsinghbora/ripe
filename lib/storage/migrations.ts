export type StorageLike = {
  getString: (key: string) => string | undefined;
  getNumber: (key: string) => number | undefined;
  set: (key: string, value: string | number | boolean) => void;
  delete: (key: string) => void;
};

export const MMKV_SCHEMA_VERSION_KEY = "mmkv_schema_version";
export const CURRENT_MMKV_SCHEMA_VERSION = 1;

function migrateV0ToV1(store: StorageLike): void {
  const rawPlan = store.getString("active_meal_plan");
  if (!rawPlan) return;
  try {
    const parsed = JSON.parse(rawPlan) as Record<string, unknown> | null;
    if (parsed && ("vratDay" in parsed || "vratDates" in parsed)) {
      const next: Record<string, unknown> = { ...parsed };
      if ("vratDay" in next && !("fastingDay" in next)) {
        next.fastingDay = next.vratDay;
      }
      if ("vratDates" in next && !("fastingDates" in next)) {
        next.fastingDates = next.vratDates;
      }
      delete next.vratDay;
      delete next.vratDates;
      store.set("active_meal_plan", JSON.stringify(next));
    }
  } catch {
    // Ignore corrupted JSON; repository fallback handles it safely.
  }
}

/**
 * Runs idempotent on-device MMKV migrations up to `CURRENT_MMKV_SCHEMA_VERSION`.
 * Returns the schema version after running.
 */
export function migrateStorage(store: StorageLike): number {
  const current = store.getNumber(MMKV_SCHEMA_VERSION_KEY) ?? 0;
  if (current >= CURRENT_MMKV_SCHEMA_VERSION) return current;

  if (current < 1) {
    migrateV0ToV1(store);
    store.set(MMKV_SCHEMA_VERSION_KEY, 1);
  }
  return CURRENT_MMKV_SCHEMA_VERSION;
}
