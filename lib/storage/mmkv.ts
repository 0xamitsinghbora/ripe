import { useMemo } from "react";
import { MMKV, useMMKVString } from "react-native-mmkv";

/** The app's local on-device store. */
export const storage = new MMKV();

/** Parses JSON from an MMKV string, returning `fallback` when missing or invalid. */
export function parseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Reads and parses a JSON value from MMKV. */
export function readJson<T>(key: string, fallback: T): T {
  return parseJson(storage.getString(key), fallback);
}

/**
 * Shared parsed-value cache keyed by storage key so multiple subscribers
 * (e.g. 10+ `useAllMeals()` hooks on Today) reuse a single `JSON.parse()` per write.
 */
const parsedJsonCache = new Map<string, { raw: string | undefined; value: unknown }>();

/**
 * A JSON value in MMKV as React state: re-renders whenever the key changes,
 * and `set` writes it. `fallback` should be a constant, so the value only
 * changes when the stored one does.
 */
export function useStoredJson<T>(key: string, fallback: T): [T, (value: T) => void] {
  const [raw, setRaw] = useMMKVString(key, storage);
  const value = useMemo(() => {
    const cached = parsedJsonCache.get(key);
    if (cached && cached.raw === raw) return cached.value as T;
    const parsed = parseJson(raw, fallback);
    if (raw !== undefined) parsedJsonCache.set(key, { raw, value: parsed });
    else parsedJsonCache.delete(key);
    return parsed;
  }, [key, raw, fallback]);
  const set = (next: T) => {
    setRaw(JSON.stringify(next));
  };
  return [value, set];
}

/** Serializes and stores a JSON value in MMKV. */
export function writeJson(key: string, value: unknown): void {
  storage.set(key, JSON.stringify(value));
}

/** Reads a string setting validated against `allowed`, returning `fallback` otherwise. */
export function readStringEnum<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T
): T {
  const stored = storage.getString(key);
  return stored && (allowed as readonly string[]).includes(stored)
    ? (stored as T)
    : fallback;
}

/** Single-document JSON store backed by one MMKV key. */
export function createJsonStore<T>(key: string, fallback: T) {
  return {
    key,
    get: (): T => readJson<T>(key, fallback),
    save: (value: T): void => {
      writeJson(key, value);
    },
    clear: (): void => {
      storage.delete(key);
    },
  };
}

/** Bounded LRU-by-timestamp MMKV cache for keyed records. */
export function createTimedCache<V>(key: string, maxEntries: number) {
  type Entry = { value: V; at: number };
  type Store = Partial<Record<string, Entry>>;

  const readStore = (): Store => readJson<Store>(key, {});

  return {
    get(entryKey: string, maxAgeMs?: number, now = Date.now()): V | null {
      const hit = readStore()[entryKey];
      if (!hit) return null;
      if (maxAgeMs !== undefined && now - hit.at > maxAgeMs) return null;
      return hit.value;
    },
    set(entryKey: string, value: V, now = Date.now()): void {
      const entries = Object.entries({ ...readStore(), [entryKey]: { value, at: now } })
        .sort((a, b) => (b[1]?.at ?? 0) - (a[1]?.at ?? 0))
        .slice(0, maxEntries);
      writeJson(key, Object.fromEntries(entries));
    },
    clear(): void {
      storage.delete(key);
    },
  };
}

/**
 * Calls `onChange` whenever `key` is written or deleted in MMKV. Returns the
 * unsubscribe function.
 *
 * State held in React (the workout contexts) must follow storage through
 * this so external resets/writes aren't overwritten by the next local save.
 */
export function subscribeToKey(key: string, onChange: () => void): () => void {
  const listener = storage.addOnValueChangedListener((changed) => {
    if (changed === key) onChange();
  });
  return () => { listener.remove(); };
}

/** The last value each key was given by `writeOwn`, as stored. */
const ownWrites = new Map<string, string | undefined>();

/** Saves state a context holds; null clears the key. Pairs with `subscribeToOthers`. */
export function writeOwn(key: string, value: unknown): void {
  const raw = value === null ? undefined : JSON.stringify(value);
  ownWrites.set(key, raw);
  if (raw === undefined) storage.delete(key);
  else storage.set(key, raw);
}

/**
 * `subscribeToKey`, minus our own `writeOwn` saves. Reading those back would
 * put a saved value over a newer one that React hasn't rendered yet.
 */
export function subscribeToOthers(key: string, onChange: () => void): () => void {
  return subscribeToKey(key, () => {
    if (storage.getString(key) !== ownWrites.get(key)) onChange();
  });
}
