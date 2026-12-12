import { workoutConfig } from "@/config/workoutConfig";
import { storage } from "../storage/mmkv";

/**
 * How each synced piece of MMKV maps to server records.
 *
 * The rest of the app keeps reading and writing MMKV exactly as before; the
 * sync engine diffs these records to find what changed. A key not listed here
 * stays on the device (theme, language, units, the in-progress workout).
 */
export type SyncAdapter = {
  /** Server collection name. Never rename one that has shipped. */
  collection: string;
  /** Whether a written MMKV key belongs to this adapter. */
  owns: (key: string) => boolean;
  /** Current local records, by id. Values must be JSON. */
  read: () => Map<string, unknown>;
  /** Writes remote changes into MMKV. `null` deletes the record. */
  apply: (changes: Map<string, unknown>) => void;
  /** Removes all local data (account switch, sign-out). */
  clear: () => void;
};

function parse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** A JSON array of objects with an `id`, stored under one key. */
function arrayAdapter(collection: string, key: string): SyncAdapter {
  type Row = { id: string };
  return {
    collection,
    owns: (k) => k === key,
    read: () => new Map(parse<Row[]>(storage.getString(key), []).map((row) => [row.id, row])),
    apply(changes) {
      const rows = parse<Row[]>(storage.getString(key), []);
      const next: Row[] = [];
      for (const row of rows) {
        if (!changes.has(row.id)) next.push(row);
        else if (changes.get(row.id) !== null) next.push(changes.get(row.id) as Row);
      }
      const known = new Set(rows.map((row) => row.id));
      for (const [id, data] of changes) {
        if (data !== null && !known.has(id)) next.push(data as Row);
      }
      storage.set(key, JSON.stringify(next));
    },
    clear: () => { storage.delete(key); },
  };
}

/** One JSON document under one key (record id "_"). */
function documentAdapter(collection: string, key: string): SyncAdapter {
  return {
    collection,
    owns: (k) => k === key,
    read() {
      const raw = storage.getString(key);
      return raw ? new Map([["_", parse<unknown>(raw, null)]]) : new Map();
    },
    apply(changes) {
      if (!changes.has("_")) return;
      const data = changes.get("_");
      if (data === null) storage.delete(key);
      else storage.set(key, JSON.stringify(data));
    },
    clear: () => { storage.delete(key); },
  };
}

/** A number under one key (record id "_"). */
function numberAdapter(collection: string, key: string): SyncAdapter {
  return {
    collection,
    owns: (k) => k === key,
    read() {
      const value = storage.getNumber(key);
      return value === undefined ? new Map() : new Map([["_", value]]);
    },
    apply(changes) {
      if (!changes.has("_")) return;
      const value = changes.get("_");
      if (typeof value === "number") storage.set(key, value);
      else storage.delete(key);
    },
    clear: () => { storage.delete(key); },
  };
}

/** One JSON document per key under a prefix; the suffix is the record id. */
function prefixAdapter(collection: string, prefix: string): SyncAdapter {
  const keys = () => storage.getAllKeys().filter((k) => k.startsWith(prefix));
  return {
    collection,
    owns: (k) => k.startsWith(prefix),
    read: () =>
      new Map(keys().map((k) => [k.slice(prefix.length), parse<unknown>(storage.getString(k), null)])),
    apply(changes) {
      for (const [id, data] of changes) {
        if (data === null) storage.delete(prefix + id);
        else storage.set(prefix + id, JSON.stringify(data));
      }
    },
    clear: () => { keys().forEach((k) => { storage.delete(k); }); },
  };
}

/**
 * The workout tracker's single document, split into one record per exercise,
 * lift log and bodyweight log, so two devices logging sets don't overwrite
 * each other's work.
 */
function workoutDataAdapter(): SyncAdapter {
  const key = workoutConfig.storageKey;
  type Doc = {
    exercises: Record<string, { id: string }>;
    liftLogs: { id: string }[];
    bodyweightLogs: { id: string }[];
  };
  const empty = (): Doc => ({ exercises: {}, liftLogs: [], bodyweightLogs: [] });
  const load = (): Doc => ({ ...empty(), ...parse<Partial<Doc>>(storage.getString(key), {}) });

  return {
    collection: "workout",
    owns: (k) => k === key,
    read() {
      const doc = load();
      const records = new Map<string, unknown>();
      for (const exercise of Object.values(doc.exercises)) records.set(`exercise:${exercise.id}`, exercise);
      for (const log of doc.liftLogs) records.set(`lift:${log.id}`, log);
      for (const log of doc.bodyweightLogs) records.set(`bodyweight:${log.id}`, log);
      return records;
    },
    apply(changes) {
      const doc = load();
      const upsert = <T extends { id: string }>(list: T[], id: string, data: unknown): T[] => {
        const rest = list.filter((row) => row.id !== id);
        return data === null ? rest : [...rest, data as T].sort(byDate);
      };
      for (const [recordId, data] of changes) {
        const [kind, id] = splitOnce(recordId, ":");
        if (kind === "exercise") {
          const { [id]: _removed, ...rest } = doc.exercises;
          doc.exercises = data === null ? rest : { ...rest, [id]: data as { id: string } };
        } else if (kind === "lift") {
          doc.liftLogs = upsert(doc.liftLogs, id, data);
        } else if (kind === "bodyweight") {
          doc.bodyweightLogs = upsert(doc.bodyweightLogs, id, data);
        }
      }
      storage.set(key, JSON.stringify(doc));
    },
    clear: () => { storage.delete(key); },
  };
}

function byDate(a: unknown, b: unknown): number {
  const time = (row: unknown) => new Date((row as { date?: string }).date ?? 0).getTime();
  return time(a) - time(b);
}

function splitOnce(value: string, separator: string): [string, string] {
  const at = value.indexOf(separator);
  return at === -1 ? [value, ""] : [value.slice(0, at), value.slice(at + 1)];
}

export const SYNC_ADAPTERS: SyncAdapter[] = [
  documentAdapter("profile", "profile"),
  arrayAdapter("meals", "meals"),
  arrayAdapter("meal_items", "meal_items"),
  documentAdapter("meal_plan", "active_meal_plan"),
  documentAdapter("workout_plan", "active_workout_plan"),
  workoutDataAdapter(),
  arrayAdapter("workout_sessions", "hevy_workout_history"),
  arrayAdapter("workout_routines", "hevy_workout_routines"),
  documentAdapter("voice_workout_aliases", "voice_workout_aliases"),
  prefixAdapter("hydration", "hydration_log_"),
  prefixAdapter("plan_log", "plan_log_"),
  arrayAdapter("recipes", "recipes"),
  arrayAdapter("favourite_foods", "favourite_foods"),
  documentAdapter("shopping_list", "shopping_checked"),
  numberAdapter("hydration_target", "hydration_custom_target_ml"),
];
