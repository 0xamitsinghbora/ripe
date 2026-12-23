import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, inArray } from "drizzle-orm";
import {
  isValidSha256Hex,
  normalizeFileExtension,
  OTA_MAX_ASSET_BYTES,
  otaAssetStorageKey,
  type OtaPlatform,
} from "../../../shared/ota";
import { first, type Db } from "../db/client";
import { otaAssets } from "../db/schema";
import { ApiError } from "../http";

export type S3OtaConfig = {
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
};

function makeS3Client(config: S3OtaConfig): S3Client {
  return new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: config.forcePathStyle ?? Boolean(config.endpoint),
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Content-addressed OTA asset store backed by a dedicated S3/R2 bucket (no expiry!)
 * or local disk (`directory`). Uploads always verify SHA-256 server-side and write
 * directly through `@aws-sdk/client-s3` (avoiding ISSUE-0115 presigned PUT quirks).
 */
export function createOtaAssetStore(deps: { db: Db; directory?: string; s3?: S3OtaConfig }) {
  const { db, directory, s3 } = deps;
  if (!s3 && !directory) {
    throw new Error("OtaAssetStore requires either s3 config (S3_OTA_BUCKET) or a local directory");
  }
  const s3Client = s3 ? makeS3Client(s3) : null;
  const diskPath = (storageKey: string) => path.join(directory ?? "", storageKey);

  return {
    async checkMissing(platform: OtaPlatform, sha256s: string[]): Promise<string[]> {
      const unique = [...new Set(sha256s)];
      if (unique.length === 0) return [];
      const existingRows = await db
        .select({ sha256: otaAssets.sha256 })
        .from(otaAssets)
        .where(and(eq(otaAssets.platform, platform), inArray(otaAssets.sha256, unique)));
      const present = new Set(existingRows.map((r) => r.sha256));
      return unique.filter((h) => !present.has(h));
    },

    async assertAllExist(platform: OtaPlatform, sha256s: string[]): Promise<void> {
      const missing = await this.checkMissing(platform, sha256s);
      if (missing.length > 0) {
        throw new ApiError(
          "bad_request",
          `Missing ${missing.length} referenced OTA asset(s), starting with ${missing[0]}`,
        );
      }
    },

    async save(params: {
      platform: OtaPlatform;
      expectedSha256: string;
      bytes: Buffer;
      contentType: string;
      fileExtension?: string;
    }): Promise<{ sha256: string; alreadyExisted: boolean }> {
      if (!isValidSha256Hex(params.expectedSha256)) {
        throw new ApiError("bad_request", "Invalid SHA-256 digest");
      }
      if (params.bytes.byteLength === 0) {
        throw new ApiError("bad_request", "Asset body cannot be empty");
      }
      if (params.bytes.byteLength > OTA_MAX_ASSET_BYTES) {
        throw new ApiError("bad_request", "Asset exceeds maximum allowed size (50 MB)");
      }
      const actualSha256 = sha256Hex(params.bytes);
      if (actualSha256 !== params.expectedSha256) {
        throw new ApiError(
          "bad_request",
          `Asset SHA-256 mismatch (expected ${params.expectedSha256}, got ${actualSha256})`,
        );
      }

      const existing = first(
        await db
          .select({ sha256: otaAssets.sha256 })
          .from(otaAssets)
          .where(and(eq(otaAssets.platform, params.platform), eq(otaAssets.sha256, actualSha256)))
          .limit(1),
      );
      if (existing) {
        return { sha256: actualSha256, alreadyExisted: true };
      }

      const storageKey = otaAssetStorageKey(params.platform, actualSha256);
      const fileExtension = normalizeFileExtension(params.fileExtension);
      const contentType = params.contentType.trim() || "application/octet-stream";

      if (s3 && s3Client) {
        await s3Client.send(
          new PutObjectCommand({
            Bucket: s3.bucket,
            Key: storageKey,
            Body: params.bytes,
            ContentType: contentType,
            CacheControl: "public, max-age=31536000, immutable",
          }),
        );
      } else if (directory) {
        const target = diskPath(storageKey);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, params.bytes);
      }

      await db
        .insert(otaAssets)
        .values({
          platform: params.platform,
          sha256: actualSha256,
          storageKey,
          contentType,
          fileExtension,
          bytes: params.bytes.byteLength,
        })
        .onConflictDoNothing();

      return { sha256: actualSha256, alreadyExisted: false };
    },

    async load(
      platform: OtaPlatform,
      sha256: string,
    ): Promise<{ bytes: Buffer; contentType: string; fileExtension: string } | null> {
      if (!isValidSha256Hex(sha256)) return null;
      const row = first(
        await db
          .select()
          .from(otaAssets)
          .where(and(eq(otaAssets.platform, platform), eq(otaAssets.sha256, sha256)))
          .limit(1),
      );
      if (!row) return null;

      if (s3 && s3Client) {
        try {
          const out = await s3Client.send(
            new GetObjectCommand({ Bucket: s3.bucket, Key: row.storageKey }),
          );
          if (!out.Body) return null;
          const arr = await out.Body.transformToByteArray();
          return {
            bytes: Buffer.from(arr),
            contentType: row.contentType,
            fileExtension: row.fileExtension,
          };
        } catch {
          return null;
        }
      }

      if (directory) {
        try {
          return {
            bytes: await readFile(diskPath(row.storageKey)),
            contentType: row.contentType,
            fileExtension: row.fileExtension,
          };
        } catch {
          return null;
        }
      }
      return null;
    },
  };
}

export type OtaAssetStore = ReturnType<typeof createOtaAssetStore>;
