import { ApiError } from "./http";

/**
 * Fixed-window rate limiter kept in memory.
 *
 * Fine for one server process. Several instances would each allow the limit,
 * so move this to Postgres or Redis before scaling out.
 */
export function createRateLimiter(options: { limit: number; windowMs: number }) {
  const windows = new Map<string, { start: number; count: number }>();

  return function hit(key: string): void {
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

  function prune(now: number) {
    for (const [key, window] of windows) {
      if (now - window.start >= options.windowMs) windows.delete(key);
    }
  }
}
