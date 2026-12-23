import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, inArray, like, lt } from "drizzle-orm";
import { first, one, type Db } from "../db/client";
import { photoBlobs, photos } from "../db/schema";
import { ApiError } from "../http";

const MAX_PHOTO_BYTES = 12 * 1024 * 1024;
const PRESIGN_TTL_SECONDS = 300;
export const PHOTO_RETENTION_DAYS = 7;
export const PHOTO_RETENTION_MS = PHOTO_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export { MAX_PHOTO_BYTES };

export type S3PhotoConfig = {
  endpoint?: string;
  /** Optional public URL used in presigned URLs returned to clients (defaults to `endpoint`). */
  publicEndpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
};

function makeS3Client(config: S3PhotoConfig, endpointOverride?: string): S3Client {
  return new S3Client({
    region: config.region,
    endpoint: endpointOverride ?? config.endpoint,
    forcePathStyle: config.forcePathStyle ?? Boolean(config.endpoint),
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

/**
 * Meal photo storage. Metadata lives in `photos`; bytes go to S3/R2
 * (when `s3` is configured), local disk (`directory`), or `photo_blobs`.
 */
export function createPhotoStore(deps: { db: Db; directory?: string; s3?: S3PhotoConfig }) {
  const { db, directory, s3 } = deps;
  const fileOf = (dir: string, photoId: string) => path.join(dir, `${photoId}.img`);
  const s3Client = s3 ? makeS3Client(s3) : null;
  const s3PresignClient = s3 ? makeS3Client(s3, s3.publicEndpoint ?? s3.endpoint) : null;

  return {
    async save(bytes: Uint8Array, contentType: string, userId?: string): Promise<string> {
      const storageKey = s3 ? `photos/${randomUUID()}.img` : null;
      if (s3 && s3Client && storageKey) {
        await s3Client.send(
          new PutObjectCommand({
            Bucket: s3.bucket,
            Key: storageKey,
            Body: bytes,
            ContentType: contentType,
            Expires: new Date(Date.now() + PHOTO_RETENTION_MS),
          }),
        );
        const row = one(
          await db
            .insert(photos)
            .values({ userId: userId ?? null, storageKey, contentType, bytes: bytes.byteLength })
            .returning({ id: photos.id }),
        );
        return row.id;
      }

      const row = one(
        await db
          .insert(photos)
          .values({ userId: userId ?? null, storageKey, contentType, bytes: bytes.byteLength })
          .returning({ id: photos.id }),
      );

      if (directory) {
        await mkdir(directory, { recursive: true });
        try {
          await writeFile(fileOf(directory, row.id), bytes);
        } catch (err) {
          await db.delete(photos).where(eq(photos.id, row.id)).catch(() => undefined);
          throw err;
        }
      } else {
        await db.insert(photoBlobs).values({ photoId: row.id, data: Buffer.from(bytes) });
      }
      return row.id;
    },

    async createPresignedUpload(
      contentType: string,
      bytes: number,
      userId?: string,
    ): Promise<{ photoId: string; uploadUrl: string; key: string; expiresInSeconds: number }> {
      if (!s3 || !s3PresignClient) {
        throw new ApiError("bad_request", "Direct S3 presigned uploads require PHOTO_STORAGE=s3");
      }
      const key = `photos/${userId ?? "anon"}/${randomUUID()}.img`;
      const row = one(
        await db
          .insert(photos)
          .values({ userId: userId ?? null, storageKey: key, contentType, bytes })
          .returning({ id: photos.id }),
      );
      const command = new PutObjectCommand({
        Bucket: s3.bucket,
        Key: key,
        ContentType: contentType,
      });
      const uploadUrl = await getSignedUrl(s3PresignClient, command, { expiresIn: PRESIGN_TTL_SECONDS });
      return { photoId: row.id, uploadUrl, key, expiresInSeconds: PRESIGN_TTL_SECONDS };
    },

    async load(
      photoId: string,
      requesterUserId?: string,
    ): Promise<{ bytes: Buffer; contentType: string } | null> {
      const row = first(
        await db
          .select()
          .from(photos)
          .where(eq(photos.id, photoId))
          .limit(1),
      );
      if (!row) return null;
      if (Date.now() - row.createdAt.getTime() > PHOTO_RETENTION_MS) {
        return null;
      }
      if (row.userId !== (requesterUserId ?? null)) {
        throw new ApiError("forbidden", "You do not have access to this photo");
      }

      if (s3 && s3Client && row.storageKey) {
        try {
          const out = await s3Client.send(new GetObjectCommand({ Bucket: s3.bucket, Key: row.storageKey }));
          if (!out.Body) return null;
          const arr = await out.Body.transformToByteArray();
          return { bytes: Buffer.from(arr), contentType: row.contentType };
        } catch {
          return null;
        }
      }

      if (!directory) {
        const blob = first(await db.select().from(photoBlobs).where(eq(photoBlobs.photoId, photoId)).limit(1));
        return blob ? { bytes: blob.data, contentType: row.contentType } : null;
      }
      try {
        return { bytes: await readFile(fileOf(directory, photoId)), contentType: row.contentType };
      } catch {
        return null;
      }
    },

    /** Deletes all photos owned by a user (for account deletion). */
    async deleteUserPhotos(userId: string): Promise<number> {
      const owned = await db
        .select({ id: photos.id, storageKey: photos.storageKey })
        .from(photos)
        .where(eq(photos.userId, userId));
      if (owned.length === 0) return 0;

      await Promise.all(
        owned.map(async (row) => {
          if (s3 && s3Client && row.storageKey) {
            await s3Client
              .send(new DeleteObjectCommand({ Bucket: s3.bucket, Key: row.storageKey }))
              .catch(() => undefined);
          } else if (directory) {
            await rm(fileOf(directory, row.id), { force: true }).catch(() => undefined);
          }
        }),
      );

      await db.delete(photos).where(inArray(photos.id, owned.map((r) => r.id)));
      return owned.length;
    },

    /** Deletes expired photos (>7 days old) from S3/disk and Postgres (`photos` + `photo_blobs`). */
    async purgeExpired(nowMs = Date.now()): Promise<number> {
      const cutoff = new Date(nowMs - PHOTO_RETENTION_MS);
      const expired = await db
        .select({ id: photos.id, storageKey: photos.storageKey })
        .from(photos)
        .where(lt(photos.createdAt, cutoff))
        .limit(500);
      if (expired.length === 0) return 0;

      await Promise.all(
        expired.map(async (row) => {
          if (s3 && s3Client && row.storageKey) {
            await s3Client.send(new DeleteObjectCommand({ Bucket: s3.bucket, Key: row.storageKey })).catch(() => undefined);
          } else if (directory) {
            await rm(fileOf(directory, row.id), { force: true }).catch(() => undefined);
          }
        }),
      );

      await db.delete(photos).where(inArray(photos.id, expired.map((r) => r.id)));
      return expired.length;
    },

    /** Deletes abandoned S3 presigned-upload metadata rows whose object never arrived. */
    async purgeOrphanPresigns(nowMs = Date.now()): Promise<number> {
      if (!s3 || !s3Client) return 0;
      const cutoff = new Date(nowMs - (PRESIGN_TTL_SECONDS + 60) * 1000);
      // Presigned keys use `photos/<userId|anon>/<uuid>.img`; direct saves use `photos/<uuid>.img`.
      const candidates = await db
        .select({ id: photos.id, storageKey: photos.storageKey })
        .from(photos)
        .where(and(like(photos.storageKey, "photos/%/%"), lt(photos.createdAt, cutoff)))
        .limit(200);
      if (candidates.length === 0) return 0;

      const missingIds: string[] = [];
      await Promise.all(
        candidates.map(async (row) => {
          if (!row.storageKey) return;
          try {
            await s3Client.send(new HeadObjectCommand({ Bucket: s3.bucket, Key: row.storageKey }));
          } catch (err: unknown) {
            const meta = (err as { $metadata?: { httpStatusCode?: number }; name?: string } | null);
            if (meta?.$metadata?.httpStatusCode === 404 || meta?.name === "NotFound") {
              missingIds.push(row.id);
            }
          }
        }),
      );
      if (missingIds.length === 0) return 0;
      await db.delete(photos).where(inArray(photos.id, missingIds));
      return missingIds.length;
    },
  };
}

export type PhotoStore = ReturnType<typeof createPhotoStore>;
