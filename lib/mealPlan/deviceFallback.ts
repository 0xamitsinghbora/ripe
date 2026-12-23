import { ApiRequestError } from "@/lib/api/errors";

/**
 * Whether a plan request that failed on the server should be made on the
 * phone instead: the server couldn't be reached or was having
 * trouble, never because it refused (bad request) or rate-limited (429).
 */
export function plansOnDevice(error: unknown): boolean {
  return error instanceof ApiRequestError && error.isTransient && error.code !== "rate_limited";
}

/**
 * Runs a server request and falls back to an on-device generator on transient
 * errors (network offline, timeout, 5xx), rethrowing 4xx rejections.
 */
export async function withDeviceFallback<T>(
  fetchServer: () => Promise<T>,
  makeLocal: () => T
): Promise<T> {
  try {
    return await fetchServer();
  } catch (error) {
    if (!plansOnDevice(error)) throw error;
    return makeLocal();
  }
}
