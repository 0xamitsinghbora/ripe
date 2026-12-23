import {
  createPrivateKey,
  createPublicKey,
  sign as cryptoSign,
  verify as cryptoVerify,
  X509Certificate,
  type KeyObject,
} from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  formatExpoSignatureHeader,
  OTA_DEFAULT_KEY_ID,
  OTA_SIGNATURE_ALG,
  parseExpectSignatureHeader,
} from "../../../shared/ota";

export type OtaSigner = {
  readonly keyid: string;
  readonly alg: typeof OTA_SIGNATURE_ALG;
  /** Signs raw UTF-8 bytes using RSA PKCS#1 v1.5 SHA-256 and returns standard Base64. */
  signBytes: (payload: Buffer) => string;
  /** Builds the RFC 8941 SFV `expo-signature` header for the exact UTF-8 payload bytes. */
  signHeader: (payload: Buffer) => string;
  /** Validates a client's `expo-expect-signature` header against this signer. */
  validateExpectHeader: (header: string | undefined) => { ok: true } | { ok: false; message: string };
};

function normalizePrivateKeyPem(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.includes("BEGIN") && trimmed.includes("PRIVATE KEY")) {
    return trimmed.replace(/\\n/g, "\n");
  }
  const decoded = Buffer.from(trimmed, "base64").toString("utf8").trim();
  if (decoded.includes("BEGIN") && decoded.includes("PRIVATE KEY")) {
    return decoded;
  }
  throw new Error("OTA_SIGNING_PRIVATE_KEY must be a PEM private key (or base64-encoded PEM)");
}

export function createOtaSigner(params: {
  privateKeyPem: string;
  keyid?: string;
}): OtaSigner {
  const keyid = params.keyid?.trim() || OTA_DEFAULT_KEY_ID;
  const normalizedPem = normalizePrivateKeyPem(params.privateKeyPem);
  const privateKey: KeyObject = createPrivateKey(normalizedPem);
  if (privateKey.asymmetricKeyType !== "rsa") {
    throw new Error(
      `OTA signing key must be RSA (got ${privateKey.asymmetricKeyType ?? "unknown"}) for ${OTA_SIGNATURE_ALG}`,
    );
  }

  const signBytes = (payload: Buffer): string =>
    cryptoSign("RSA-SHA256", payload, privateKey).toString("base64");

  return {
    keyid,
    alg: OTA_SIGNATURE_ALG,
    signBytes,
    signHeader: (payload: Buffer) =>
      formatExpoSignatureHeader({
        signatureBase64: signBytes(payload),
        keyid,
        alg: OTA_SIGNATURE_ALG,
      }),
    validateExpectHeader(header) {
      const parsed = parseExpectSignatureHeader(header);
      if (!parsed.expectsSignature) return { ok: true };
      if (parsed.alg && parsed.alg !== OTA_SIGNATURE_ALG) {
        return { ok: false, message: `Unsupported signature algorithm: ${parsed.alg}` };
      }
      if (parsed.keyid && parsed.keyid !== keyid) {
        return { ok: false, message: `Unknown signing keyid: ${parsed.keyid}` };
      }
      return { ok: true };
    },
  };
}

export async function loadOtaSignerFromConfig(config: {
  privateKey?: string;
  privateKeyPath?: string;
  keyid?: string;
}): Promise<OtaSigner> {
  let pem = config.privateKey;
  if (!pem && config.privateKeyPath) {
    const resolved = path.resolve(config.privateKeyPath);
    pem = await readFile(resolved, "utf8");
  }
  if (!pem) {
    throw new Error(
      "OTA signing private key is required (set OTA_SIGNING_PRIVATE_KEY or OTA_SIGNING_PRIVATE_KEY_PATH)",
    );
  }
  return createOtaSigner({ privateKeyPem: pem, keyid: config.keyid });
}

/** Verifies a Base64 RSA-SHA256 signature against a PEM X.509 certificate or public key. */
export function verifyOtaSignature(params: {
  certificatePem: string;
  payload: Buffer;
  signatureBase64: string;
}): boolean {
  const pubKey = params.certificatePem.includes("BEGIN CERTIFICATE")
    ? new X509Certificate(params.certificatePem).publicKey
    : createPublicKey(params.certificatePem);
  const sig = Buffer.from(params.signatureBase64, "base64");
  return cryptoVerify("RSA-SHA256", params.payload, pubKey, sig);
}
