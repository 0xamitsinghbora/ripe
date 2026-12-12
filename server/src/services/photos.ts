import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { first, one, type Db } from "../db/client";
import { photoBlobs, photos } from "../db/schema";

const MAX_PHOTO_BYTES = 12 * 1024 * 1024;

export { MAX_PHOTO_BYTES };

/**
 * Meal photo storage. The `photos` row is always in the database; the bytes
 * go to local disk, one folder per user, or, without a `directory`, into the
 * `photo_blobs` table (for hosts whose disk doesn't survive a restart).
 *
 * Behind this interface so it can move to object storage (S3, R2) without
 * touching the routes.
 */
export function createPhotoStore(deps: { db: Db; directory?: string }) {
  const { db, directory } = deps;
  const fileOf = (dir: string, userId: string, photoId: string) => path.join(dir, userId, `${photoId}.img`);

  return {
    async save(userId: string, bytes: Uint8Array, contentType: string): Promise<string> {
      const row = one(
        await db
          .insert(photos)
          .values({ userId, contentType, bytes: bytes.byteLength })
          .returning({ id: photos.id })
      );
      if (directory) {
        await mkdir(path.join(directory, userId), { recursive: true });
        await writeFile(fileOf(directory, userId, row.id), bytes);
      } else {
        await db.insert(photoBlobs).values({ photoId: row.id, data: Buffer.from(bytes) });
      }
      return row.id;
    },

    async load(userId: string, photoId: string): Promise<{ bytes: Buffer; contentType: string } | null> {
      const row = first(
        await db
          .select()
          .from(photos)
          .where(and(eq(photos.id, photoId), eq(photos.userId, userId)))
          .limit(1)
      );
      if (!row) return null;
      if (!directory) {
        const blob = first(await db.select().from(photoBlobs).where(eq(photoBlobs.photoId, photoId)).limit(1));
        return blob ? { bytes: blob.data, contentType: row.contentType } : null;
      }
      try {
        return { bytes: await readFile(fileOf(directory, userId, photoId)), contentType: row.contentType };
      } catch {
        return null;
      }
    },

    /** Removes every stored photo of a user (account deletion). */
    async removeAll(userId: string): Promise<void> {
      if (directory) {
        await rm(path.join(directory, userId), { recursive: true, force: true });
      } else {
        // photo_blobs rows go with their photos (ON DELETE CASCADE).
        await db.delete(photos).where(eq(photos.userId, userId));
      }
    },
  };
}

export type PhotoStore = ReturnType<typeof createPhotoStore>;
