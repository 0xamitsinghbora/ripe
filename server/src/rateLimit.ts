import { ApiError } from "./http";

/**
 * Fixed-window in-memory rate limiter.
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
