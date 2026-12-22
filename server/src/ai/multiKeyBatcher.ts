/**
 * Multi-key concurrent batcher for offline Gemini scripts (`recipes:prebuild`, `cache:warm`).
 *
 * Spreads requests across any number of Gemini API keys with:
 * - per-key concurrency limits and optional RPM pacing (`minIntervalMsPerKey`)
 * - real HTTP/Gemini error classification (401/403 invalid key, 429 daily vs minute quota, 5xx/network)
 * - per-key exponential backoff cooldown with jitter (parses `retryDelay` hints when present)
 * - automatic failover & requeue onto remaining healthy keys without losing items
 * - graceful abort support (e.g. SIGINT) so callers can flush progress cleanly
 * - masked key labels so raw API keys are never written to logs
 */
import { readFileSync } from "node:fs";

export type ClassifiedErrorKind = "auth" | "quota_daily" | "rate_limit" | "transient" | "fatal";

export type ClassifiedError = {
  kind: ClassifiedErrorKind;
  status?: number;
  retryAfterMs?: number;
  message: string;
};

export type KeyState = "active" | "exhausted" | "invalid";

export type KeyStats = {
  keyIndex: number;
  keyLabel: string;
  state: KeyState;
  succeeded: number;
  failed: number;
  rateLimits: number;
  transientErrors: number;
  lastError?: string;
};

export type KeyStatusEvent = {
  keyIndex: number;
  keyLabel: string;
  previousState: KeyState;
  state: KeyState;
  reason: string;
  cooldownMs?: number;
};

export type ExecutionContext = {
  apiKey: string;
  keyIndex: number;
  keyLabel: string;
  attempt: number;
};

export type MultiKeyBatchOptions<TItem, TResult> = {
  items: readonly TItem[];
  keys: readonly string[];
  /** Maximum concurrent in-flight requests per key (default: 2). */
  concurrencyPerKey?: number;
  /** Minimum delay between starting consecutive requests on the same key (default: 0). */
  minIntervalMsPerKey?: number;
  /** Retries allowed per item for transient errors (default: 3). */
  maxRetriesPerItem?: number;
  /** Consecutive 429 rate-limit errors before marking a key exhausted for this run (default: 5). */
  maxConsecutiveRateLimits?: number;
  /** Base cooldown in ms after a 429 rate limit without an explicit retry hint (default: 5000). */
  baseCooldownMs?: number;
  /** Maximum cooldown cap in ms (default: 60000). */
  maxCooldownMs?: number;
  /** Optional abort signal for graceful shutdown (leaves remaining items unprocessed). */
  signal?: AbortSignal;
  /** Injectable clock for tests. */
  now?: () => number;
  /** Injectable sleep for tests. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** Injectable RNG (0..1) for tests. */
  random?: () => number;
  execute: (item: TItem, ctx: ExecutionContext) => Promise<TResult>;
  onSuccess?: (
    item: TItem,
    result: TResult,
    meta: { keyIndex: number; keyLabel: string; succeeded: number; total: number; elapsedMs: number },
  ) => void | Promise<void>;
  onItemFailed?: (
    item: TItem,
    error: unknown,
    meta: { keyIndex: number; keyLabel: string; kind: ClassifiedErrorKind; attempts: number },
  ) => void | Promise<void>;
  onKeyCooldown?: (info: { keyIndex: number; keyLabel: string; cooldownMs: number; consecutive: number; reason: string }) => void;
  onKeyStatusChange?: (event: KeyStatusEvent) => void;
};

export type MultiKeyBatchSummary = {
  total: number;
  succeeded: number;
  failed: number;
  unprocessed: number;
  stoppedOnQuota: boolean;
  allKeysInvalid: boolean;
  aborted: boolean;
  elapsedMs: number;
  keys: KeyStats[];
};

type KeySlot = KeyStats & {
  apiKey: string;
  inFlight: number;
  nextAllowedAt: number;
  consecutiveRateLimits: number;
  consecutiveTransient: number;
};

type QueuedItem<TItem> = {
  item: TItem;
  index: number;
  attempts: number;
  itemRetries: number;
  keySwitches: number;
};

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function splitKeyList(raw: string): string[] {
  const out: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const cleanLine = line.replace(/#.*$/, "").trim();
    if (!cleanLine) continue;
    for (const part of cleanLine.split(/[,;\s]+/)) {
      const key = stripQuotes(part);
      if (key) out.push(key);
    }
  }
  return out;
}

/**
 * Collects Gemini API keys from CLI flags, a key file, `GEMINI_API_KEYS`,
 * `GEMINI_API_KEY_*`, and `GEMINI_API_KEY`, trimmed and deduplicated in order.
 */
export function parseApiKeys(options?: {
  cliKeys?: string;
  keysFile?: string;
  env?: NodeJS.ProcessEnv;
}): string[] {
  const env = options?.env ?? process.env;
  const candidates: string[] = [];

  if (options?.cliKeys) candidates.push(...splitKeyList(options.cliKeys));
  if (options?.keysFile) {
    candidates.push(...splitKeyList(readFileSync(options.keysFile, "utf8")));
  }
  if (env.GEMINI_API_KEYS) candidates.push(...splitKeyList(env.GEMINI_API_KEYS));

  const numberedVars = Object.keys(env)
    .filter((name) => /^GEMINI_API_KEY_[A-Za-z0-9_]+$/.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  for (const name of numberedVars) {
    const value = env[name];
    if (value) candidates.push(...splitKeyList(value));
  }

  if (env.GEMINI_API_KEY) candidates.push(...splitKeyList(env.GEMINI_API_KEY));

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const key of candidates) {
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(key);
    }
  }
  return unique;
}

/** Returns a safe log label without revealing the full API key. */
export function maskApiKey(key: string, index: number): string {
  const suffix = key.length > 4 ? key.slice(-4) : "****";
  return `key#${index + 1} (…${suffix})`;
}

/** Extracts an explicit retry delay hint (in ms) from a Gemini error message or headers. */
export function parseRetryAfterMs(error: unknown, message: string): number | undefined {
  if (error && typeof error === "object" && "headers" in error) {
    const headers = (error as { headers?: { get?: (name: string) => string | null } }).headers;
    const retryAfter = headers?.get?.("retry-after");
    if (retryAfter) {
      const secs = Number(retryAfter);
      if (Number.isFinite(secs) && secs >= 0) return Math.round(secs * 1000);
    }
  }
  const delayJson = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i.exec(message);
  if (delayJson) return Math.ceil(Number(delayJson[1]) * 1000);
  const retryIn = /retry\s+in\s+(\d+(?:\.\d+)?)\s*(ms|s|m)?/i.exec(message);
  if (retryIn) {
    const n = Number(retryIn[1]);
    const unit = (retryIn.at(2) ?? "s").toLowerCase();
    if (unit === "ms") return Math.ceil(n);
    if (unit === "m") return Math.ceil(n * 60_000);
    return Math.ceil(n * 1000);
  }
  return undefined;
}

/** Classifies a raw `@google/genai` or network error for multi-key scheduling. */
export function classifyGeminiError(error: unknown): ClassifiedError {
  const status =
    error && typeof error === "object" && "status" in error && typeof (error as { status?: unknown }).status === "number"
      ? (error as { status: number }).status
      : undefined;
  const rawMessage = error instanceof Error ? error.message : String(error);
  const message = rawMessage.slice(0, 300);

  if (
    status === 401 ||
    status === 403 ||
    /API_KEY_INVALID|API key not valid|API key expired|PERMISSION_DENIED/i.test(rawMessage)
  ) {
    return { kind: "auth", status, message };
  }

  if (status === 429 || /RESOURCE_EXHAUSTED|\b429\b|quota|rate limit/i.test(rawMessage)) {
    const retryAfterMs = parseRetryAfterMs(error, rawMessage);
    const isDaily = /PerDay|per\s*day|daily\s+quota|\bRPD\b|limit:\s*0\b/i.test(rawMessage);
    return {
      kind: isDaily ? "quota_daily" : "rate_limit",
      status,
      retryAfterMs,
      message,
    };
  }

  if (
    status === 408 ||
    (status !== undefined && status >= 500) ||
    /timeout|timed out|ETIMEDOUT|ECONNRESET|ENOTFOUND|EAI_AGAIN|fetch failed|network|socket hang up|overloaded|UNAVAILABLE/i.test(
      rawMessage,
    )
  ) {
    return { kind: "transient", status, message };
  }

  return { kind: "fatal", status, message };
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function pickReadySlot(slots: readonly KeySlot[], cursor: number, concurrencyPerKey: number): { slot: KeySlot; nextCursor: number } | null {
  let best: KeySlot | null = null;
  let bestIndex = -1;
  for (let offset = 0; offset < slots.length; offset++) {
    const idx = (cursor + offset) % slots.length;
    const slot = slots[idx];
    if (slot.state !== "active" || slot.inFlight >= concurrencyPerKey) continue;
    if (
      !best ||
      slot.nextAllowedAt < best.nextAllowedAt ||
      (slot.nextAllowedAt === best.nextAllowedAt && slot.inFlight < best.inFlight)
    ) {
      best = slot;
      bestIndex = idx;
    }
  }
  return best ? { slot: best, nextCursor: (bestIndex + 1) % slots.length } : null;
}

/**
 * Runs `items` concurrently across all supplied Gemini API keys, automatically
 * rotating keys, backing off on 429s, disabling invalid/daily-exhausted keys,
 * and requeuing interrupted work onto healthy keys.
 */
export async function runMultiKeyBatch<TItem, TResult>(
  options: MultiKeyBatchOptions<TItem, TResult>,
): Promise<MultiKeyBatchSummary> {
  const { items, keys, execute } = options;
  if (keys.length === 0) {
    throw new Error("runMultiKeyBatch requires at least one Gemini API key");
  }

  const concurrencyPerKey = Math.max(1, Math.floor(options.concurrencyPerKey ?? 2));
  const minIntervalMsPerKey = Math.max(0, Math.floor(options.minIntervalMsPerKey ?? 0));
  const maxRetriesPerItem = Math.max(0, Math.floor(options.maxRetriesPerItem ?? 3));
  const maxConsecutiveRateLimits = Math.max(1, Math.floor(options.maxConsecutiveRateLimits ?? 5));
  const baseCooldownMs = Math.max(100, Math.floor(options.baseCooldownMs ?? 5_000));
  const maxCooldownMs = Math.max(baseCooldownMs, Math.floor(options.maxCooldownMs ?? 60_000));
  const maxKeySwitches = Math.max(keys.length * 3, 20);
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;
  const signal = options.signal;

  const startedAt = now();
  const slots: KeySlot[] = keys.map((apiKey, keyIndex) => ({
    apiKey,
    keyIndex,
    keyLabel: maskApiKey(apiKey, keyIndex),
    state: "active",
    inFlight: 0,
    nextAllowedAt: 0,
    consecutiveRateLimits: 0,
    consecutiveTransient: 0,
    succeeded: 0,
    failed: 0,
    rateLimits: 0,
    transientErrors: 0,
  }));

  const pending: QueuedItem<TItem>[] = items.map((item, index) => ({
    item,
    index,
    attempts: 0,
    itemRetries: 0,
    keySwitches: 0,
  }));

  const activePromises = new Map<number, Promise<void>>();
  let nextTaskId = 0;
  let cursor = 0;
  let succeeded = 0;
  let failed = 0;
  let sawQuota = false;

  const setKeyState = (slot: KeySlot, state: KeyState, reason: string) => {
    if (slot.state === state) return;
    const previousState = slot.state;
    slot.state = state;
    slot.lastError = reason;
    options.onKeyStatusChange?.({
      keyIndex: slot.keyIndex,
      keyLabel: slot.keyLabel,
      previousState,
      state,
      reason,
    });
  };

  const computeCooldown = (consecutive: number, retryAfterMs?: number): number => {
    if (retryAfterMs !== undefined && Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
      return Math.min(maxCooldownMs, Math.max(250, Math.round(retryAfterMs)));
    }
    const exp = Math.min(maxCooldownMs, baseCooldownMs * 2 ** Math.min(consecutive - 1, 6));
    const jitter = 0.9 + random() * 0.2;
    return Math.min(maxCooldownMs, Math.round(exp * jitter));
  };

  const dispatch = (slot: KeySlot, entry: QueuedItem<TItem>) => {
    const attempt = entry.attempts + 1;
    entry.attempts = attempt;
    slot.inFlight++;
    if (minIntervalMsPerKey > 0) {
      slot.nextAllowedAt = Math.max(slot.nextAllowedAt, now() + minIntervalMsPerKey);
    }

    const taskId = nextTaskId++;
    const task = (async () => {
      try {
        let result: TResult;
        try {
          result = await execute(entry.item, {
            apiKey: slot.apiKey,
            keyIndex: slot.keyIndex,
            keyLabel: slot.keyLabel,
            attempt,
          });
        } catch (error) {
          const info = classifyGeminiError(error);
          slot.lastError = info.message;

          if (info.kind === "auth") {
            setKeyState(slot, "invalid", info.message);
            if (!signal?.aborted && entry.keySwitches < maxKeySwitches) {
              entry.keySwitches++;
              pending.unshift(entry);
            } else {
              slot.failed++;
              failed++;
              await options.onItemFailed?.(entry.item, error, {
                keyIndex: slot.keyIndex,
                keyLabel: slot.keyLabel,
                kind: info.kind,
                attempts: entry.attempts,
              });
            }
          } else if (info.kind === "quota_daily") {
            sawQuota = true;
            slot.rateLimits++;
            setKeyState(slot, "exhausted", info.message);
            if (!signal?.aborted && entry.keySwitches < maxKeySwitches) {
              entry.keySwitches++;
              pending.unshift(entry);
            } else {
              slot.failed++;
              failed++;
              await options.onItemFailed?.(entry.item, error, {
                keyIndex: slot.keyIndex,
                keyLabel: slot.keyLabel,
                kind: info.kind,
                attempts: entry.attempts,
              });
            }
          } else if (info.kind === "rate_limit") {
            sawQuota = true;
            slot.rateLimits++;
            slot.consecutiveRateLimits++;
            if (slot.consecutiveRateLimits >= maxConsecutiveRateLimits) {
              setKeyState(slot, "exhausted", `exhausted after ${slot.consecutiveRateLimits} consecutive rate limits: ${info.message}`);
            } else {
              const cooldownMs = computeCooldown(slot.consecutiveRateLimits, info.retryAfterMs);
              slot.nextAllowedAt = Math.max(slot.nextAllowedAt, now() + cooldownMs);
              options.onKeyCooldown?.({
                keyIndex: slot.keyIndex,
                keyLabel: slot.keyLabel,
                cooldownMs,
                consecutive: slot.consecutiveRateLimits,
                reason: info.message,
              });
            }
            if (!signal?.aborted && entry.keySwitches < maxKeySwitches) {
              entry.keySwitches++;
              pending.unshift(entry);
            } else {
              slot.failed++;
              failed++;
              await options.onItemFailed?.(entry.item, error, {
                keyIndex: slot.keyIndex,
                keyLabel: slot.keyLabel,
                kind: info.kind,
                attempts: entry.attempts,
              });
            }
          } else if (info.kind === "transient") {
            slot.transientErrors++;
            slot.consecutiveTransient++;
            const cooldownMs = Math.min(15_000, 1_500 * 2 ** Math.min(slot.consecutiveTransient - 1, 3));
            slot.nextAllowedAt = Math.max(slot.nextAllowedAt, now() + cooldownMs);
            if (!signal?.aborted && entry.itemRetries < maxRetriesPerItem) {
              entry.itemRetries++;
              pending.push(entry);
            } else {
              slot.failed++;
              failed++;
              await options.onItemFailed?.(entry.item, error, {
                keyIndex: slot.keyIndex,
                keyLabel: slot.keyLabel,
                kind: info.kind,
                attempts: entry.attempts,
              });
            }
          } else {
            slot.failed++;
            failed++;
            await options.onItemFailed?.(entry.item, error, {
              keyIndex: slot.keyIndex,
              keyLabel: slot.keyLabel,
              kind: info.kind,
              attempts: entry.attempts,
            });
          }
          return;
        }

        slot.succeeded++;
        slot.consecutiveRateLimits = 0;
        slot.consecutiveTransient = 0;
        succeeded++;
        await options.onSuccess?.(entry.item, result, {
          keyIndex: slot.keyIndex,
          keyLabel: slot.keyLabel,
          succeeded,
          total: items.length,
          elapsedMs: Math.max(0, now() - startedAt),
        });
      } finally {
        slot.inFlight--;
        activePromises.delete(taskId);
      }
    })();

    activePromises.set(taskId, task);
  };

  while (activePromises.size > 0 || (!signal?.aborted && pending.length > 0 && slots.some((s) => s.state === "active"))) {
    const activeKeyCount = slots.reduce((n, s) => n + (s.state === "active" ? 1 : 0), 0);

    // Fill every ready key slot while we have pending items and are not aborting.
    while (!signal?.aborted && pending.length > 0 && activeKeyCount > 0) {
      const picked = pickReadySlot(slots, cursor, concurrencyPerKey);
      if (!picked) break;
      const waitMs = picked.slot.nextAllowedAt - now();
      if (waitMs > 0) break;
      cursor = picked.nextCursor;
      const entry = pending.shift();
      if (!entry) break;
      dispatch(picked.slot, entry);
    }

    if (activePromises.size === 0) {
      if (signal?.aborted) break;
      if (pending.length === 0) break;
      const remainingActive = slots.some((s) => s.state === "active");
      if (!remainingActive) break;
      const picked = pickReadySlot(slots, cursor, concurrencyPerKey);
      if (!picked) break;
      const waitMs = picked.slot.nextAllowedAt - now();
      if (waitMs > 0) {
        await sleep(waitMs, signal);
      }
      continue;
    }

    const canDispatchSoon =
      !signal?.aborted && pending.length > 0 && slots.some((s) => s.state === "active");
    if (canDispatchSoon) {
      const picked = pickReadySlot(slots, cursor, concurrencyPerKey);
      if (picked) {
        const waitMs = picked.slot.nextAllowedAt - now();
        if (waitMs <= 0) continue;
        await Promise.race([...activePromises.values(), sleep(waitMs, signal)]);
        continue;
      }
    }

    await Promise.race(activePromises.values());
  }

  const keyStats: KeyStats[] = slots.map((s) => ({
    keyIndex: s.keyIndex,
    keyLabel: s.keyLabel,
    state: s.state,
    succeeded: s.succeeded,
    failed: s.failed,
    rateLimits: s.rateLimits,
    transientErrors: s.transientErrors,
    ...(s.lastError ? { lastError: s.lastError } : {}),
  }));

  const anyActive = slots.some((s) => s.state === "active");
  const allKeysInvalid = slots.every((s) => s.state === "invalid");
  const stoppedOnQuota = !signal?.aborted && pending.length > 0 && !anyActive && sawQuota;

  return {
    total: items.length,
    succeeded,
    failed,
    unprocessed: pending.length,
    stoppedOnQuota,
    allKeysInvalid,
    aborted: Boolean(signal?.aborted),
    elapsedMs: Math.max(0, now() - startedAt),
    keys: keyStats,
  };
}
