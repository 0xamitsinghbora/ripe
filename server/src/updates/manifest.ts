import { randomBytes } from "node:crypto";
import {
  otaAssetStorageKey,
  trimTrailingSlash,
  type OtaAssetInput,
  type OtaChannel,
  type OtaManifest,
  type OtaNoUpdateDirective,
  type OtaPlatform,
} from "../../../shared/ota";

export type OtaUpdateRecord = {
  id: string;
  channel: OtaChannel;
  platform: OtaPlatform;
  runtimeVersion: string;
  launchAssetSha256: string;
  assets: OtaAssetInput[];
  metadata: {
    message?: string;
    gitCommit?: string;
    launchAssetContentType?: string;
    launchAssetExtension?: string;
    expoClient?: Record<string, unknown>;
  } | null;
  isActive: boolean;
  createdAt: Date;
};

/** Converts a lowercase 64-char hex SHA-256 digest to Expo's unpadded base64url hash. */
export function sha256HexToBase64Url(hex: string): string {
  return Buffer.from(hex, "hex").toString("base64url");
}

function buildAssetUrl(params: {
  platform: OtaPlatform;
  sha256: string;
  publicAssetBaseUrl?: string;
  requestOrigin: string;
}): string {
  const key = otaAssetStorageKey(params.platform, params.sha256);
  if (params.publicAssetBaseUrl) {
    return `${trimTrailingSlash(params.publicAssetBaseUrl)}/${key}`;
  }
  return `${trimTrailingSlash(params.requestOrigin)}/updates/${key}`;
}

export function buildOtaManifest(params: {
  record: OtaUpdateRecord;
  publicAssetBaseUrl?: string;
  requestOrigin: string;
}): { manifest: OtaManifest; manifestBytes: Buffer } {
  const { record, publicAssetBaseUrl, requestOrigin } = params;
  const urlFor = (sha256: string) =>
    buildAssetUrl({ platform: record.platform, sha256, publicAssetBaseUrl, requestOrigin });

  const launchContentType = record.metadata?.launchAssetContentType ?? "application/javascript";
  const launchExtension = record.metadata?.launchAssetExtension;

  const manifest: OtaManifest = {
    id: record.id,
    createdAt: record.createdAt.toISOString(),
    runtimeVersion: record.runtimeVersion,
    launchAsset: {
      hash: sha256HexToBase64Url(record.launchAssetSha256),
      key: record.launchAssetSha256,
      contentType: launchContentType,
      ...(launchExtension ? { fileExtension: launchExtension } : {}),
      url: urlFor(record.launchAssetSha256),
    },
    assets: record.assets.map((asset) => ({
      hash: sha256HexToBase64Url(asset.sha256),
      key: asset.sha256,
      contentType: asset.contentType,
      fileExtension: asset.fileExtension,
      url: urlFor(asset.sha256),
    })),
    metadata: {},
    extra: {
      ...(record.metadata?.expoClient ? { expoClient: record.metadata.expoClient } : {}),
      channel: record.channel,
      ...(record.metadata?.message ? { message: record.metadata.message } : {}),
      ...(record.metadata?.gitCommit ? { gitCommit: record.metadata.gitCommit } : {}),
    },
  };

  return {
    manifest,
    manifestBytes: Buffer.from(JSON.stringify(manifest), "utf8"),
  };
}

export function buildNoUpdateDirectiveBytes(): Buffer {
  const body: OtaNoUpdateDirective = { type: "noUpdateAvailable" };
  return Buffer.from(JSON.stringify(body), "utf8");
}

/**
 * Serializes a single Protocol v1 `multipart/mixed` response part with strict CRLF
 * line endings, preserving the exact signed UTF-8 payload bytes without re-encoding.
 */
export function buildMultipartMixedResponse(params: {
  partName: "manifest" | "directive";
  bodyBytes: Buffer;
  signatureHeader: string;
  boundary?: string;
}): { contentType: string; body: Buffer } {
  const boundary = params.boundary ?? `----ripe-ota-${randomBytes(12).toString("hex")}`;
  const headerBlock = [
    `--${boundary}`,
    `Content-Disposition: form-data; name="${params.partName}"`,
    "Content-Type: application/json; charset=utf-8",
    `expo-signature: ${params.signatureHeader}`,
    "",
    "",
  ].join("\r\n");
  const footer = `\r\n--${boundary}--\r\n`;
  return {
    contentType: `multipart/mixed; boundary=${boundary}`,
    body: Buffer.concat([Buffer.from(headerBlock, "utf8"), params.bodyBytes, Buffer.from(footer, "utf8")]),
  };
}
