import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import type { Readable } from "node:stream";

/**
 * Fetches a page from the public internet for a URL a user gave us, without
 * letting that URL reach the server's own network (SSRF):
 *
 * - every address a host resolves to must be public, and the socket connects
 *   to the address that was checked (no second DNS lookup to race);
 * - redirects are followed by hand, each hop checked again, at most 3;
 * - only HTML (or plain text) is read, and at most `maxBytes` of it.
 *
 * Numeric hosts (`http://2130706433`, `0177.0.0.1`) need no special case: the
 * URL parser turns them into dotted IPv4, which is then checked like any other.
 */

/**
 * Addresses a user-supplied URL may never reach. Two lists, because a
 * BlockList matches IPv4 against IPv4-mapped IPv6 rules: one list holding
 * `::ffff:0:0/96` would block every IPv4 address.
 */
const BLOCKED_V4 = new BlockList();
const BLOCKED_V6 = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], // "this network"; 0.0.0.0 reaches localhost
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8],
  ["169.254.0.0", 16], // link-local, cloud metadata (169.254.169.254)
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved + broadcast
] as const) {
  BLOCKED_V4.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  ["::", 128], // unspecified
  ["::1", 128], // loopback
  ["::", 96], // IPv4-compatible (deprecated)
  ["::ffff:0:0", 96], // IPv4-mapped: ::ffff:127.0.0.1
  ["64:ff9b::", 96], // NAT64
  ["64:ff9b:1::", 48],
  ["100::", 64], // discard
  ["2001::", 23], // IETF protocol assignments (incl. Teredo)
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4 can wrap any IPv4
  ["fc00::", 7], // unique local
  ["fe80::", 10], // link-local
  ["fec0::", 10], // site-local (deprecated)
  ["ff00::", 8], // multicast
] as const) {
  BLOCKED_V6.addSubnet(net, prefix, "ipv6");
}

/** True when `address` is an IP literal on the public internet. */
export function isPublicAddress(address: string): boolean {
  const ip = address.startsWith("[") && address.endsWith("]") ? address.slice(1, -1) : address;
  const family = isIP(ip);
  if (family === 4) return !BLOCKED_V4.check(ip, "ipv4");
  if (family === 6) {
    // Zone ids (fe80::1%eth0) are only meaningful on link-local addresses.
    if (ip.includes("%")) return false;
    return !BLOCKED_V6.check(ip, "ipv6");
  }
  return false;
}

export class UnsafeUrlError extends Error {}

const BLOCKED_NAME = /(^|\.)(localhost|local|internal|localdomain|home\.arpa)$/;

/**
 * Throws `UnsafeUrlError` unless `raw` is an http(s) URL whose host could be
 * public. Names are checked again after DNS, at connect time.
 */
export function parsePublicUrl(raw: string | URL): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeUrlError("Invalid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UnsafeUrlError("Only http and https URLs are supported");
  }
  if (url.username || url.password) throw new UnsafeUrlError("URLs with credentials are not allowed");
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) throw new UnsafeUrlError("Invalid URL");
  const literal = host.startsWith("[") ? host.slice(1, -1) : host;
  if (isIP(literal)) {
    if (!isPublicAddress(literal)) throw new UnsafeUrlError("Local or private URLs are not allowed");
  } else if (BLOCKED_NAME.test(host) || !host.includes(".")) {
    throw new UnsafeUrlError("Local or private URLs are not allowed");
  }
  return url;
}

type ResolveAll = (hostname: string) => Promise<LookupAddress[]>;

const systemResolve: ResolveAll = (hostname) =>
  new Promise((resolve, reject) => {
    dnsLookup(hostname, { all: true, order: "verbatim" }, (err, addresses) => {
      if (err) reject(err);
      else resolve(addresses);
    });
  });

/**
 * A `lookup` for http.request that resolves through `resolve`, refuses the
 * host if *any* of its addresses is private (so a name can't mix one public
 * and one private record and win a race), and hands the socket the first one.
 */
export function publicOnlyLookup(
  resolve: ResolveAll = systemResolve,
  allowAddress: (address: string) => boolean = isPublicAddress,
): LookupFunction {
  return (hostname, options, callback) => {
    resolve(hostname).then(
      (addresses) => {
        const wanted = options.family === 4 || options.family === 6 ? options.family : 0;
        const usable = addresses.filter((a) => wanted === 0 || a.family === wanted);
        if (usable.length === 0) {
          callback(Object.assign(new Error(`No address for ${hostname}`), { code: "ENOTFOUND" }), "", 0);
          return;
        }
        const bad = addresses.find((a) => !allowAddress(a.address));
        if (bad) {
          callback(new UnsafeUrlError(`${hostname} resolves to a private address`), "", 0);
          return;
        }
        if (options.all) {
          (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, usable);
        } else {
          callback(null, usable[0].address, usable[0].family);
        }
      },
      (err: unknown) => {
        callback(err instanceof Error ? err : new Error(String(err)), "", 0);
      },
    );
  };
}

export type PublicFetchOptions = {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  userAgent?: string;
  /** DNS resolution; replaced in tests. */
  resolve?: ResolveAll;
  /** Which resolved addresses may be connected to; tests widen it to reach a local server. */
  allowAddress?: (address: string) => boolean;
  /** Content types accepted (lowercase, without parameters). */
  accept?: readonly string[];
};

export type PublicPage = { url: string; status: number; contentType: string; body: string; truncated: boolean };

const DEFAULT_ACCEPT = ["text/html", "application/xhtml+xml", "text/plain"] as const;

/**
 * GETs `rawUrl` under the rules at the top of this file. Throws
 * `UnsafeUrlError` for a URL (or redirect) that would leave the public
 * internet; other failures (timeouts, non-2xx, wrong type) throw plain errors.
 */
export async function fetchPublicPage(rawUrl: string, options: PublicFetchOptions = {}): Promise<PublicPage> {
  const {
    timeoutMs = 5000,
    maxBytes = 1024 * 1024,
    maxRedirects = 3,
    userAgent = "RipeNutritionBot/1.0 (+https://ripe.app)",
    resolve = systemResolve,
    accept = DEFAULT_ACCEPT,
    allowAddress = isPublicAddress,
  } = options;
  const signal = AbortSignal.timeout(timeoutMs);
  const lookup = publicOnlyLookup(resolve, allowAddress);
  let url = parsePublicUrl(rawUrl);

  for (let hop = 0; ; hop++) {
    const res = await request(url, { lookup, signal, userAgent });
    const status = res.statusCode ?? 0;
    if (status >= 300 && status < 400 && res.headers.location) {
      res.resume();
      if (hop >= maxRedirects) throw new Error("Too many redirects");
      url = parsePublicUrl(new URL(res.headers.location, url));
      continue;
    }
    if (status < 200 || status >= 300) {
      res.resume();
      throw new Error(`HTTP ${status}`);
    }
    const contentType = (res.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
    if (!accept.includes(contentType)) {
      res.resume();
      throw new Error(`Unsupported content type: ${contentType || "none"}`);
    }
    const { text, truncated } = await readCapped(decode(res), maxBytes, res);
    return { url: url.toString(), status, contentType, body: text, truncated };
  }
}

function request(
  url: URL,
  opts: { lookup: LookupFunction; signal: AbortSignal; userAgent: string },
): Promise<http.IncomingMessage> {
  const client = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = client.request(url, {
      method: "GET",
      lookup: opts.lookup,
      signal: opts.signal,
      // A fresh socket per request: a pooled one could have been opened for another host check.
      agent: false,
      headers: {
        "user-agent": opts.userAgent,
        accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
        "accept-encoding": "gzip, deflate, br",
      },
    });
    req.once("response", resolve);
    req.once("error", reject);
    req.end();
  });
}

function decode(res: http.IncomingMessage): Readable {
  switch ((res.headers["content-encoding"] ?? "").trim().toLowerCase()) {
    case "gzip":
    case "x-gzip":
      return res.pipe(createGunzip());
    case "deflate":
      return res.pipe(createInflate());
    case "br":
      return res.pipe(createBrotliDecompress());
    default:
      return res;
  }
}

/** Reads at most `maxBytes` of decoded body, then stops the download. */
async function readCapped(
  stream: Readable,
  maxBytes: number,
  source: http.IncomingMessage,
): Promise<{ text: string; truncated: boolean }> {
  const chunks: Buffer[] = [];
  let size = 0;
  let truncated = false;
  try {
    for await (const chunk of stream) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string);
      const room = maxBytes - size;
      if (buf.length >= room) {
        chunks.push(buf.subarray(0, room));
        truncated = true;
        break;
      }
      chunks.push(buf);
      size += buf.length;
    }
  } finally {
    if (stream !== source) stream.destroy();
    source.destroy();
  }
  return { text: Buffer.concat(chunks).toString("utf8"), truncated };
}
