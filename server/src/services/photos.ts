import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { first, one, type Db } from "../db/client";
import { photos } from "../db/schema";

const MAX_PHOTO_BYTES = 12 * 1024 * 1024;

export { MAX_PHOTO_BYTES };

/**
 * Meal photo storage on local disk, one folder per user.
 *
 * Behind this interface so it can move to object storage (S3, R2) without
 * touching the routes.
 */
export function createPhotoStore(deps: { db: Db; directory: string }) {
  const { db, directory } = deps;
  const fileOf = (userId: string, photoId: string) => path.join(directory, userId, `${photoId}.img`);

  return {
    async save(userId: string, bytes: Uint8Array, contentType: string): Promise<string> {
      const row = one(
        await db
          .insert(photos)
          .values({ userId, contentType, bytes: bytes.byteLength })
          .returning({ id: photos.id })
      );
      await mkdir(path.join(directory, userId), { recursive: true });
      await writeFile(fileOf(userId, row.id), bytes);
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
      try {
        return { bytes: await readFile(fileOf(userId, photoId)), contentType: row.contentType };
      } catch {
        return null;
      }
    },

    /** Removes every stored photo of a user (account deletion). */
    async removeAll(userId: string): Promise<void> {
      await rm(path.join(directory, userId), { recursive: true, force: true });
    },
  };
}

export type PhotoStore = ReturnType<typeof createPhotoStore>;
