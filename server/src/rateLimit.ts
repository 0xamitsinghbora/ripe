import { ApiError } from "./http";
import type { RedisClient } from "./services/cache";

/**
 * Fixed-window rate limiter with optional Redis distributed backend (ISS-086),
 * falling back cleanly to local memory in single-process / test runs.
 */
export function createRateLimiter(options: { limit: number; windowMs: number; redis?: RedisClient; prefix?: string }) {
  const windows = new Map<string, { start: number; count: number }>();

  function hitLocal(key: string): void {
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
  }

  async function hitAsync(key: string): Promise<void> {
    if (options.redis) {
      try {
        const count = await options.redis.incr(`${options.prefix ?? "rl"}:${key}`, options.windowMs);
        if (count > options.limit) {
          throw new ApiError("rate_limited", "Too many requests. Slow down a little.");
        }
        return;
      } catch (error) {
        if (error instanceof ApiError) throw error;
      }
    }
    hitLocal(key);
  }

  function prune(now: number) {
    for (const [key, window] of windows) {
      if (now - window.start >= options.windowMs) windows.delete(key);
    }
  }

  return Object.assign(hitLocal, { hitAsync });
}
