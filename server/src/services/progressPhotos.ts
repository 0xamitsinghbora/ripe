import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq, inArray } from "drizzle-orm";
import { first, one, type Db } from "../db/client";
import { progressPhotos } from "../db/schema";
import { ApiError } from "../http";
import type { S3PhotoConfig } from "./photos";

export type ProgressPhotoKind = "skin" | "body";

function makeClient(config: S3PhotoConfig): S3Client {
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

/**
 * Persistent progress-photo storage shared by skin check-ins and body progress photos.
 * Uses a dedicated bucket (`S3_PROGRESS_BUCKET`, default `ripe-progress`) with NO 7-day
 * expiry rule so progress timelines persist across devices until deleted by the user.
 */
export function createProgressPhotoStore(deps: {
  db: Db;
  directory?: string;
  s3?: S3PhotoConfig;
}) {
  const { db, directory, s3 } = deps;
  const s3Client = s3 ? makeClient(s3) : null;
  const fileOf = (dir: string, id: string) => path.join(dir, `${id}.img`);

  return {
    async save(input: {
      userId: string;
      kind: ProgressPhotoKind;
      bytes: Uint8Array;
      contentType: string;
    }): Promise<string> {
      const storageKey = s3 ? `progress/${input.kind}/${input.userId}/${randomUUID()}.img` : null;

      if (s3 && s3Client && storageKey) {
        await s3Client.send(
          new PutObjectCommand({
            Bucket: s3.bucket,
            Key: storageKey,
            Body: input.bytes,
            ContentType: input.contentType,
          }),
        );
        try {
          const row = one(
            await db
              .insert(progressPhotos)
              .values({
                userId: input.userId,
                kind: input.kind,
                storageKey,
                contentType: input.contentType,
                bytes: input.bytes.byteLength,
              })
              .returning({ id: progressPhotos.id }),
          );
          return row.id;
        } catch (err) {
          await s3Client
            .send(new DeleteObjectCommand({ Bucket: s3.bucket, Key: storageKey }))
            .catch(() => undefined);
          throw err;
        }
      }

      if (directory) {
        const row = one(
          await db
            .insert(progressPhotos)
            .values({
              userId: input.userId,
              kind: input.kind,
              storageKey: null,
              contentType: input.contentType,
              bytes: input.bytes.byteLength,
            })
            .returning({ id: progressPhotos.id }),
        );
        await mkdir(directory, { recursive: true });
        try {
          await writeFile(fileOf(directory, row.id), input.bytes);
        } catch (err) {
          await db.delete(progressPhotos).where(eq(progressPhotos.id, row.id)).catch(() => undefined);
          throw err;
        }
        return row.id;
      }

      const row = one(
        await db
          .insert(progressPhotos)
          .values({
            userId: input.userId,
            kind: input.kind,
            storageKey: null,
            contentType: input.contentType,
            bytes: input.bytes.byteLength,
            data: Buffer.from(input.bytes),
          })
          .returning({ id: progressPhotos.id }),
      );
      return row.id;
    },

    async load(
      photoId: string,
      requesterUserId: string,
    ): Promise<{ bytes: Buffer; contentType: string } | null> {
      const row = first(
        await db
          .select()
          .from(progressPhotos)
          .where(eq(progressPhotos.id, photoId))
          .limit(1),
      );
      if (!row) return null;
      if (row.userId !== requesterUserId) {
        throw new ApiError("not_found", "Progress photo not found");
      }

      if (s3 && s3Client && row.storageKey) {
        try {
          const out = await s3Client.send(
            new GetObjectCommand({ Bucket: s3.bucket, Key: row.storageKey }),
          );
          if (!out.Body) return null;
          const arr = await out.Body.transformToByteArray();
          return { bytes: Buffer.from(arr), contentType: row.contentType };
        } catch {
          return null;
        }
      }

      if (directory) {
        try {
          return { bytes: await readFile(fileOf(directory, row.id)), contentType: row.contentType };
        } catch {
          return null;
        }
      }

      return row.data ? { bytes: row.data, contentType: row.contentType } : null;
    },

    async deleteOne(photoId: string, requesterUserId: string): Promise<boolean> {
      const row = first(
        await db
          .select({ id: progressPhotos.id, userId: progressPhotos.userId, storageKey: progressPhotos.storageKey })
          .from(progressPhotos)
          .where(eq(progressPhotos.id, photoId))
          .limit(1),
      );
      if (row?.userId !== requesterUserId) return false;

      if (s3 && s3Client && row.storageKey) {
        await s3Client
          .send(new DeleteObjectCommand({ Bucket: s3.bucket, Key: row.storageKey }))
          .catch(() => undefined);
      } else if (directory) {
        await rm(fileOf(directory, row.id), { force: true }).catch(() => undefined);
      }

      await db.delete(progressPhotos).where(eq(progressPhotos.id, row.id));
      return true;
    },

    async deleteUserPhotos(userId: string): Promise<number> {
      const owned = await db
        .select({ id: progressPhotos.id, storageKey: progressPhotos.storageKey })
        .from(progressPhotos)
        .where(eq(progressPhotos.userId, userId));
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

      await db
        .delete(progressPhotos)
        .where(inArray(progressPhotos.id, owned.map((r) => r.id)));
      return owned.length;
    },
  };
}

export type ProgressPhotoStore = ReturnType<typeof createProgressPhotoStore>;
