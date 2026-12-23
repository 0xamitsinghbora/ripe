export const DEFAULT_DEV_ORIGINS = [
  "http://localhost:*",
  "http://127.0.0.1:*",
] as const;

/** True when `origin` points to localhost or loopback (127.0.0.1). */
export function isLocalDevOrigin(origin: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(origin);
}
