/**
 * Pure TypeScript contract & helpers for Ripe's self-hosted Expo Updates v1 server.
 * Shared across `server/` and `scripts/ota/` (no React, Expo, or Node built-ins).
 */

export const OTA_CHANNELS = ["development", "preview", "production"] as const;
export type OtaChannel = (typeof OTA_CHANNELS)[number];

export const OTA_PLATFORMS = ["ios", "android"] as const;
export type OtaPlatform = (typeof OTA_PLATFORMS)[number];

export const OTA_PROTOCOL_VERSION = "1";
export const OTA_SFV_VERSION = "0";
export const OTA_DEFAULT_KEY_ID = "main";
export const OTA_SIGNATURE_ALG = "rsa-v1_5-sha256";
export const OTA_MAX_ASSET_BYTES = 50 * 1024 * 1024;
export const OTA_MAX_ASSETS_PER_UPDATE = 1000;

export const SHA256_HEX_RE = /^[a-f0-9]{64}$/;
export const RUNTIME_VERSION_RE = /^[a-zA-Z0-9._-]{1,128}$/;

export function isOtaChannel(value: string): value is OtaChannel {
  return (OTA_CHANNELS as readonly string[]).includes(value);
}

export function isOtaPlatform(value: string): value is OtaPlatform {
  return (OTA_PLATFORMS as readonly string[]).includes(value);
}

export function isValidSha256Hex(value: string): boolean {
  return SHA256_HEX_RE.test(value);
}

export function isValidRuntimeVersion(value: string): boolean {
  return RUNTIME_VERSION_RE.test(value);
}

/** Ensures a file extension starts with `.` (or is empty) and has safe characters. */
export function normalizeFileExtension(ext: string | undefined): string {
  if (!ext) return "";
  const trimmed = ext.trim().toLowerCase();
  if (!trimmed) return "";
  const withDot = trimmed.startsWith(".") ? trimmed : `.${trimmed}`;
  return /^\.[a-z0-9]+$/.test(withDot) ? withDot : "";
}

/** Strips any trailing slash from a base URL. */
export function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

/**
 * Formats an Expo Updates v1 `expo-signature` RFC 8941 Structured Field Value header.
 * `signatureBase64` must be standard padded Base64 over the exact UTF-8 part bytes.
 */
export function formatExpoSignatureHeader(params: {
  signatureBase64: string;
  keyid: string;
  alg?: string;
}): string {
  const alg = params.alg ?? OTA_SIGNATURE_ALG;
  return `sig="${params.signatureBase64}", keyid="${params.keyid}", alg="${alg}"`;
}

/** Parses `keyid` and `alg` from a client's `expo-expect-signature` header. */
export function parseExpectSignatureHeader(header: string | undefined): {
  expectsSignature: boolean;
  keyid?: string;
  alg?: string;
} {
  if (!header?.trim()) return { expectsSignature: false };
  const keyidMatch = /\bkeyid="([^"]+)"/.exec(header);
  const algMatch = /\balg="([^"]+)"/.exec(header);
  return {
    expectsSignature: /\bsig\b/.test(header),
    keyid: keyidMatch?.[1],
    alg: algMatch?.[1],
  };
}

/** Builds a storage key under the dedicated OTA bucket (no 7-day expiry rule). */
export function otaAssetStorageKey(platform: OtaPlatform, sha256Hex: string): string {
  return `assets/${platform}/${sha256Hex}`;
}

export type OtaAssetInput = {
  sha256: string;
  contentType: string;
  fileExtension: string;
};

export type OtaLaunchAssetInput = {
  sha256: string;
  contentType: string;
  fileExtension?: string;
};

export type OtaPublishUpdateRequest = {
  channel: OtaChannel;
  platform: OtaPlatform;
  runtimeVersion: string;
  launchAsset: OtaLaunchAssetInput;
  assets: OtaAssetInput[];
  message?: string;
  gitCommit?: string;
  expoClient?: Record<string, unknown>;
  activate?: boolean;
};

export type OtaPublishUpdateResponse = {
  id: string;
  channel: OtaChannel;
  platform: OtaPlatform;
  runtimeVersion: string;
  isActive: boolean;
  createdAt: string;
};

export type OtaAssetCheckRequest = {
  platform: OtaPlatform;
  sha256s: string[];
};

export type OtaAssetCheckResponse = {
  missing: string[];
};

export type OtaAssetUploadResponse = {
  sha256: string;
  alreadyExisted: boolean;
};

export type OtaUpdateSummary = {
  id: string;
  channel: OtaChannel;
  platform: OtaPlatform;
  runtimeVersion: string;
  isActive: boolean;
  assetCount: number;
  message: string | null;
  gitCommit: string | null;
  createdAt: string;
};

export type OtaManifestAsset = {
  hash: string;
  key: string;
  contentType: string;
  fileExtension: string;
  url: string;
};

export type OtaManifest = {
  id: string;
  createdAt: string;
  runtimeVersion: string;
  launchAsset: {
    hash: string;
    key: string;
    contentType: string;
    fileExtension?: string;
    url: string;
  };
  assets: OtaManifestAsset[];
  metadata: Record<string, string>;
  extra: {
    expoClient?: Record<string, unknown>;
    channel: OtaChannel;
    message?: string;
    gitCommit?: string;
  };
};

export type OtaNoUpdateDirective = {
  type: "noUpdateAvailable";
};
