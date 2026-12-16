import { isIP } from "node:net";

/**
 * Which proxy, if any, sits in front of the server and may tell us the
 * client's address. Anything a client sends itself can't be trusted, so
 * the header that counts is the one *our* proxy sets:
 *
 * - `none`: no proxy; the socket's address is the client.
 * - `cloudflare`: `CF-Connecting-IP`. Only safe if the origin accepts
 *   traffic from Cloudflare alone, or a client can send the header directly.
 * - a number N: N proxies each append to `X-Forwarded-For`; the client is the
 *   Nth address from the right (the left part is whatever the client sent).
 */
export type TrustedProxy = "none" | "cloudflare" | number;

export function parseTrustedProxy(raw: string): TrustedProxy | null {
  const value = raw.trim().toLowerCase();
  if (value === "" || value === "none") return "none";
  if (value === "cloudflare") return "cloudflare";
  if (/^\d+$/.test(value)) {
    const hops = Number(value);
    if (hops === 0) return "none";
    if (hops <= 10) return hops;
  }
  return null;
}

/** A bare IP, without an IPv4-mapped prefix or port; null if it isn't one. */
function normalizeIp(raw: string | undefined): string | null {
  if (!raw) return null;
  let ip = raw.trim();
  if (ip.startsWith("[") && ip.includes("]")) ip = ip.slice(1, ip.indexOf("]")); // [::1]:443
  else if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(ip)) ip = ip.slice(0, ip.lastIndexOf(":")); // 1.2.3.4:443
  if (ip.toLowerCase().startsWith("::ffff:") && isIP(ip.slice(7)) === 4) ip = ip.slice(7);
  return isIP(ip) ? ip.toLowerCase() : null;
}

/**
 * The address rate limits are keyed by. Falls back to the socket's address
 * (or "unknown") when the trusted header is missing or malformed: a request
 * can lose its own bucket, never pick a new one.
 */
export function resolveClientIp(input: {
  trust: TrustedProxy;
  socketIp?: string;
  forwardedFor?: string;
  cfConnectingIp?: string;
}): string {
  const socket = normalizeIp(input.socketIp);
  const fallback = socket ?? "unknown";
  if (input.trust === "none") return fallback;
  if (input.trust === "cloudflare") return normalizeIp(input.cfConnectingIp) ?? fallback;

  // Nearest hop last: [...what the client sent, ...what our proxies appended, socket].
  const chain = [...(input.forwardedFor ?? "").split(","), input.socketIp ?? ""];
  const index = chain.length - 1 - input.trust;
  // Fewer entries than proxies: the request skipped part of the chain; take the farthest we have.
  return normalizeIp(chain[Math.max(0, index)]) ?? fallback;
}
