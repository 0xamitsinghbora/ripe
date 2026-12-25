import { ApiError } from "./http";
import type { ValkeyClient } from "./services/valkey";

export type RateLimiter = (key: string) => Promise<void>;

/**
 * Fixed-window in-memory rate limiter (used in tests or when Valkey is unset).
 */
export function createRateLimiter(options: { limit: number; windowMs: number }) {
  const windows = new Map<string, { start: number; count: number }>();

  function prune(now: number) {
    for (const [key, window] of windows) {
      if (now - window.start >= options.windowMs) windows.delete(key);
    }
  }

  return function hitLocal(key: string): void {
    const now = Date.now();
    const current = windows.get(key);
    if (!current || now - current.start >= options.windowMs) {
      windows.set(key, { start: now, count: 1 });
      if (windows.size > 10_000) prune(now);
      return;
    }
    current.count++;
    if (current.count > options.limit) {
      throw new ApiError("rate_limited", "Too many requests. Slow down a little.");
    }
  };
}

/**
 * Distributed fixed-window rate limiter backed by Valkey (`INCR` + `PEXPIRE`).
 * Falls back to the local in-memory limiter if Valkey is unconfigured or errors.
 */
export function createSharedRateLimiter(options: {
  limit: number;
  windowMs: number;
  prefix: string;
  valkey?: ValkeyClient | null;
}) {
  const localFallback = createRateLimiter({ limit: options.limit, windowMs: options.windowMs });

  return async function hitShared(key: string): Promise<void> {
    const valkey = options.valkey;
    if (valkey?.status !== "ready") {
      localFallback(key);
      return;
    }
    const bucket = `rl:${options.prefix}:${key}`;
    try {
      const count = await valkey.incr(bucket);
      if (count === 1) {
        await valkey.pexpire(bucket, options.windowMs);
      }
      if (count > options.limit) {
        throw new ApiError("rate_limited", "Too many requests. Slow down a little.");
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      localFallback(key);
    }
  };
}
