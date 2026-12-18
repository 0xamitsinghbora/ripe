import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import { setAttestationHeaderProvider } from "../api/client";
import { createHmacAttestationHeaderProvider } from "./attestation";

function getAppAttestSecret(): string | undefined {
  const extra = Constants.expoConfig?.extra as { attestSecret?: string } | undefined;
  return extra?.attestSecret?.trim() || undefined;
}

function randomHexNonce(): string {
  try {
    const bytes = Crypto.getRandomBytes(12);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return `${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
  }
}

/**
 * Registers client HMAC app-attestation headers when `EXPO_PUBLIC_APP_ATTEST_SECRET`
 * is bundled into the build (matching `APP_ATTEST_SECRET` on the server).
 */
export function registerAttestationProvider(): void {
  const secret = getAppAttestSecret();
  if (!secret) {
    setAttestationHeaderProvider(null);
    return;
  }
  setAttestationHeaderProvider(createHmacAttestationHeaderProvider(secret, randomHexNonce));
}
