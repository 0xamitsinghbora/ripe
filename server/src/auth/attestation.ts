import { createHmac, timingSafeEqual } from "node:crypto";
import type { ValkeyClient } from "../services/valkey";

export type AppAttestationVerifier = (headers: Headers, path: string) => Promise<boolean> | boolean;

const ATTEST_WINDOW_MS = 5 * 60 * 1000;
const NONCE_TTL_MS = ATTEST_WINDOW_MS * 2;
const MAX_LOCAL_NONCES = 20_000;

export type HmacAttestationOptions = {
  valkey?: ValkeyClient | null;
  now?: () => number;
};

/**
 * Verifies signed client app-attestation headers (`X-App-Attest` or `X-Play-Integrity`)
 * using a shared HMAC proof (`v1.<timestampMs>.<nonce>.<hexSig>`) with single-use
 * nonce replay protection, or a custom native Play Integrity / Apple App Attest
 * verifier passed in `createApp`.
 */
export function createHmacAttestationVerifier(
  secret: string,
  options: HmacAttestationOptions = {},
): AppAttestationVerifier {
  const seenNonces = new Map<string, number>();
  const nowFn = options.now ?? Date.now;

  function pruneLocalNonces(now: number): void {
    for (const [k, exp] of seenNonces) {
      if (exp <= now) seenNonces.delete(k);
    }
  }

  function consumeLocalNonce(nonceKey: string, now: number): boolean {
    const existingExp = seenNonces.get(nonceKey);
    if (existingExp !== undefined && existingExp > now) {
      return false;
    }
    if (seenNonces.size >= MAX_LOCAL_NONCES) {
      pruneLocalNonces(now);
      if (seenNonces.size >= MAX_LOCAL_NONCES) {
        const oldest = seenNonces.keys().next().value;
        if (oldest !== undefined) seenNonces.delete(oldest);
      }
    }
    seenNonces.set(nonceKey, now + NONCE_TTL_MS);
    return true;
  }

  async function consumeNonce(nonceKey: string, now: number): Promise<boolean> {
    if (options.valkey) {
      try {
        const res = await options.valkey.set(`attest:nonce:${nonceKey}`, "1", "PX", NONCE_TTL_MS, "NX");
        return res === "OK";
      } catch {
        // Fall back to in-memory nonce tracking if Valkey is temporarily unavailable.
      }
    }
    return consumeLocalNonce(nonceKey, now);
  }

  return async (headers) => {
    const raw = headers.get("x-app-attest") ?? headers.get("x-play-integrity") ?? "";
    const parts = raw.trim().split(".");
    if (parts.length !== 4 || parts[0] !== "v1") return false;
    const ts = Number(parts[1]);
    const nonce = parts[2];
    const sigHex = parts[3];
    if (!Number.isFinite(ts) || !nonce || nonce.length > 64 || !/^[0-9a-f]{64}$/i.test(sigHex)) {
      return false;
    }
    const now = nowFn();
    if (Math.abs(now - ts) > ATTEST_WINDOW_MS) return false;

    const expected = createHmac("sha256", secret).update(`v1.${parts[1]}.${nonce}`).digest();
    const actual = Buffer.from(sigHex, "hex");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      return false;
    }

    return consumeNonce(`${parts[1]}:${nonce}`, now);
  };
}
