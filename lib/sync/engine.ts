import { AppState, type AppStateStatus } from "react-native";
import { MMKV } from "react-native-mmkv";
import type { SyncChange } from "@/shared/api";
import { pullChanges, pushChanges } from "../api/client";
import { ApiRequestError } from "../api/errors";
import { getAccessToken, getAccount, onSessionLost } from "../api/session";
import { storage } from "../storage/mmkv";
import logError from "../utils/logError";
import { SYNC_ADAPTERS, type SyncAdapter } from "./adapters";

/**
 * Offline-first sync between MMKV and the server.
 *
 * - Local writes: an MMKV listener notices a synced key changed, the adapter's
 *   records are diffed against the shadow (the last state both sides agreed
 *   on), and each difference becomes an outbox entry stamped with the time.
 * - Push: the outbox is sent in batches; entries are dropped once stored.
 * - Pull: changes after the cursor are applied, unless a newer local edit to
 *   the same record is still waiting in the outbox (it wins and is pushed).
 *
 * Diffing makes every step idempotent: applying a pulled change updates the
 * shadow first, so the listener that fires for it finds nothing to send.
 *
 * Sync bookkeeping lives in its own MMKV instance so wiping user data never
 * touches it by accident.
 */

const state = new MMKV({ id: "ripe-sync" });
const CURSOR_KEY = "cursor";
const OUTBOX_KEY = "outbox";
const ACCOUNT_KEY = "account_id";
const shadowKey = (collection: string) => `shadow:${collection}`;
const noop = () => undefined;

const PUSH_BATCH = 200;
const LOCAL_DEBOUNCE_MS = 400;
const PUSH_DEBOUNCE_MS = 2_000;
const PERIODIC_MS = 60_000;
const MAX_BACKOFF_MS = 5 * 60_000;

export type SyncStatus = {
  phase: "idle" | "syncing" | "offline" | "error";
  /** Local changes not yet on the server. */
  pending: number;
  lastSyncedAt: number | null;
};

/** Record id -> JSON of the last state both sides agreed on. */
type Shadow = Map<string, string>;
/** `collection\0id` -> the newest unsent local change to that record. */
type Outbox = Map<string, SyncChange>;

const outboxKey = (collection: string, id: string) => `${collection}\u0000${id}`;

function readMap<V>(key: string): Map<string, V> {
  const raw = state.getString(key);
  if (!raw) return new Map();
  try {
    return new Map(Object.entries(JSON.parse(raw) as Record<string, V>));
  } catch {
    return new Map();
  }
}

function writeMap(key: string, map: Map<string, unknown>): void {
  state.set(key, JSON.stringify(Object.fromEntries(map)));
}

const readOutbox = (): Outbox => readMap<SyncChange>(OUTBOX_KEY);
const readShadow = (collection: string): Shadow => readMap<string>(shadowKey(collection));

let status: SyncStatus = {
  phase: "idle",
  pending: readOutbox().size,
  lastSyncedAt: null,
};
const statusListeners = new Set<(status: SyncStatus) => void>();

function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  statusListeners.forEach((listener) => { listener(status); });
}

export function getSyncStatus(): SyncStatus {
  return status;
}

export function subscribeToSyncStatus(listener: (status: SyncStatus) => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

// --- Local change detection -------------------------------------------------------

/** Compares an adapter's records to its shadow and queues the differences. */
function captureLocalChanges(adapter: SyncAdapter): void {
  const { collection } = adapter;
  const shadow = readShadow(collection);
  const outbox = readOutbox();
  const now = Date.now();
  let changed = false;

  const current = adapter.read();
  const nextShadow: Shadow = new Map();
  for (const [id, data] of current) {
    const json = JSON.stringify(data);
    nextShadow.set(id, json);
    if (shadow.get(id) !== json) {
      outbox.set(outboxKey(collection, id), { collection, id, data, deleted: false, updatedAt: now });
      changed = true;
    }
  }
  for (const id of shadow.keys()) {
    if (!current.has(id)) {
      outbox.set(outboxKey(collection, id), { collection, id, data: null, deleted: true, updatedAt: now });
      changed = true;
    }
  }

  if (!changed) return;
  writeMap(shadowKey(collection), nextShadow);
  writeMap(OUTBOX_KEY, outbox);
  setStatus({ pending: outbox.size });
  schedulePush();
}

const dirtyAdapters = new Set<SyncAdapter>();
let localTimer: ReturnType<typeof setTimeout> | null = null;

function onLocalWrite(key: string) {
  const adapter = SYNC_ADAPTERS.find((candidate) => candidate.owns(key));
  if (!adapter || paused) return;
  dirtyAdapters.add(adapter);
  // Repositories write several keys in a burst (a meal, then its items, then
  // totals); one diff per burst is enough.
  localTimer ??= setTimeout(() => {
    localTimer = null;
    const batch = [...dirtyAdapters];
    dirtyAdapters.clear();
    batch.forEach(captureLocalChanges);
  }, LOCAL_DEBOUNCE_MS);
}

// --- Push & pull ---------------------------------------------------------------------

async function push(): Promise<void> {
  for (;;) {
    const batch = [...readOutbox()].slice(0, PUSH_BATCH);
    if (batch.length === 0) return;

    await pushChanges(batch.map(([, change]) => change));

    // Drop what was sent, unless it was edited again while in flight.
    const latest = readOutbox();
    for (const [key, sent] of batch) {
      if (latest.get(key)?.updatedAt === sent.updatedAt) latest.delete(key);
    }
    writeMap(OUTBOX_KEY, latest);
    setStatus({ pending: latest.size });
  }
}

async function pull(): Promise<void> {
  let cursor = state.getNumber(CURSOR_KEY) ?? 0;
  for (;;) {
    const page = await pullChanges(cursor);
    applyRemote(page.changes);
    cursor = page.cursor;
    state.set(CURSOR_KEY, cursor);
    if (!page.hasMore) return;
  }
}

function applyRemote(changes: SyncChange[]): void {
  if (changes.length === 0) return;
  const outbox = readOutbox();
  const byAdapter = new Map<SyncAdapter, Map<string, unknown>>();

  for (const change of changes) {
    const adapter = SYNC_ADAPTERS.find((candidate) => candidate.collection === change.collection);
    if (!adapter) continue; // From a newer app version; ignore.

    const key = outboxKey(change.collection, change.id);
    const local = outbox.get(key);
    if (local && local.updatedAt > change.updatedAt) continue; // Our newer edit wins.
    outbox.delete(key);

    const pending = byAdapter.get(adapter) ?? new Map<string, unknown>();
    pending.set(change.id, change.deleted ? null : change.data);
    byAdapter.set(adapter, pending);
  }

  for (const [adapter, pending] of byAdapter) {
    // Shadow first, so the MMKV listener fired by `apply` finds no difference.
    const shadow = readShadow(adapter.collection);
    for (const [id, data] of pending) {
      if (data === null) shadow.delete(id);
      else shadow.set(id, JSON.stringify(data));
    }
    writeMap(shadowKey(adapter.collection), shadow);
    adapter.apply(pending);
  }

  writeMap(OUTBOX_KEY, outbox);
  setStatus({ pending: outbox.size });
}

// --- Scheduling --------------------------------------------------------------------

let running: Promise<void> | null = null;
let again = false;
const wasCalledAgain = () => again;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let backoffMs = 5_000;
let paused = false;

function schedulePush() {
  if (pushTimer || paused) return;
  pushTimer = setTimeout(() => {
    pushTimer = null;
    void syncNow();
  }, PUSH_DEBOUNCE_MS);
}

/**
 * Pushes local changes, then pulls remote ones. Safe to call any time;
 * overlapping calls coalesce into one extra run.
 */
export function syncNow(): Promise<void> {
  if (paused) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      let repeat = true;
      while (repeat) {
        again = false;
        setStatus({ phase: "syncing" });
        await bindAccount();
        // Flush pending local diffs before pushing.
        SYNC_ADAPTERS.forEach(captureLocalChanges);
        await push();
        await pull();
        // Set by calls that arrived while this run was in flight.
        repeat = wasCalledAgain();
      }
      backoffMs = 5_000;
      setStatus({ phase: "idle", lastSyncedAt: Date.now() });
    } catch (error) {
      const offline = error instanceof ApiRequestError && error.isTransient;
      if (!offline) logError("sync failed", error);
      setStatus({ phase: offline ? "offline" : "error" });
      retryTimer ??= setTimeout(() => {
        retryTimer = null;
        void syncNow();
      }, backoffMs);
      backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
    } finally {
      running = null;
    }
  })();
  return running;
}

/**
 * Sync state belongs to one account. If the session now points at another
 * (a new guest after the old session was revoked), everything local is
 * re-sent to it from scratch.
 */
async function bindAccount(): Promise<void> {
  await getAccessToken(); // Creates the guest account on first contact.
  const account = getAccount();
  const bound = state.getString(ACCOUNT_KEY);
  if (account && bound !== account.id) {
    resetSyncState();
    state.set(ACCOUNT_KEY, account.id);
  }
}

function resetSyncState() {
  state.delete(CURSOR_KEY);
  state.delete(OUTBOX_KEY);
  for (const adapter of SYNC_ADAPTERS) state.delete(shadowKey(adapter.collection));
  setStatus({ pending: 0 });
}

// --- Lifecycle ---------------------------------------------------------------------

let started = false;

/** Starts watching MMKV and syncing. Call once at app start. */
export function startSync(): () => void {
  if (started) return noop;
  started = true;

  const listener = storage.addOnValueChangedListener(onLocalWrite);
  const appState = AppState.addEventListener("change", (next: AppStateStatus) => {
    if (next === "active") void syncNow();
  });
  const periodic = setInterval(() => {
    if (AppState.currentState === "active") void syncNow();
  }, PERIODIC_MS);
  const lost = onSessionLost(() => void syncNow());

  void syncNow();

  return () => {
    started = false;
    listener.remove();
    appState.remove();
    clearInterval(periodic);
    lost();
  };
}

/**
 * Replaces all synced local data with the active account's server copy.
 * Used after signing into an existing account from another device's guest.
 */
export async function replaceLocalDataFromServer(): Promise<void> {
  paused = true;
  try {
    await running?.catch(noop);
    if (localTimer) clearTimeout(localTimer);
    localTimer = null;
    dirtyAdapters.clear();
    SYNC_ADAPTERS.forEach((adapter) => { adapter.clear(); });
    resetSyncState();
    const account = getAccount();
    if (account) state.set(ACCOUNT_KEY, account.id);
  } finally {
    paused = false;
  }
  // The clears above fired listeners while paused; the shadow is empty, so a
  // diff now sees nothing local and the pull fills everything in.
  await syncNow();
  if (status.phase !== "idle") {
    throw new ApiRequestError("offline", "Could not download your data");
  }
}

/** Forgets everything local: user data and sync state (sign-out, deletion). */
export function wipeLocalData(): void {
  paused = true;
  try {
    if (localTimer) clearTimeout(localTimer);
    localTimer = null;
    dirtyAdapters.clear();
    SYNC_ADAPTERS.forEach((adapter) => { adapter.clear(); });
    resetSyncState();
    state.delete(ACCOUNT_KEY);
  } finally {
    paused = false;
  }
}
