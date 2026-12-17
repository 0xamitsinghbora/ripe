import { createHmac, timingSafeEqual } from "node:crypto";

export type AppAttestationVerifier = (headers: Headers, path: string) => Promise<boolean> | boolean;

const ATTEST_WINDOW_MS = 5 * 60 * 1000;

/**
 * Verifies signed client app-attestation headers (`X-App-Attest` or `X-Play-Integrity`)
 * using a shared HMAC proof (`v1.<timestampMs>.<nonce>.<hexSig>`), or a custom
 * native Play Integrity / Apple App Attest verifier passed in `createApp`.
 */
export function createHmacAttestationVerifier(secret: string): AppAttestationVerifier {
  return (headers) => {
    const raw = headers.get("x-app-attest") ?? headers.get("x-play-integrity") ?? "";
    const parts = raw.trim().split(".");
    if (parts.length !== 4 || parts[0] !== "v1") return false;
    const ts = Number(parts[1]);
    const nonce = parts[2];
    const sigHex = parts[3];
    if (!Number.isFinite(ts) || !nonce || nonce.length > 64 || !/^[0-9a-f]{64}$/i.test(sigHex)) {
      return false;
    }
    if (Math.abs(Date.now() - ts) > ATTEST_WINDOW_MS) return false;

    const expected = createHmac("sha256", secret).update(`v1.${parts[1]}.${nonce}`).digest();
    const actual = Buffer.from(sigHex, "hex");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  };
}
