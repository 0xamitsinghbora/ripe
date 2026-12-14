import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { first, one, type Db } from "../db/client";
import { photoBlobs, photos } from "../db/schema";

const MAX_PHOTO_BYTES = 12 * 1024 * 1024;

export { MAX_PHOTO_BYTES };

/**
 * Meal photo storage. The `photos` row is always in the database; the bytes
 * go to local disk or, without a `directory`, into the `photo_blobs` table.
 */
export function createPhotoStore(deps: { db: Db; directory?: string }) {
  const { db, directory } = deps;
  const fileOf = (dir: string, photoId: string) => path.join(dir, `${photoId}.img`);

  return {
    async save(bytes: Uint8Array, contentType: string): Promise<string> {
      const row = one(
        await db
          .insert(photos)
          .values({ contentType, bytes: bytes.byteLength })
          .returning({ id: photos.id })
      );
      if (directory) {
        await mkdir(directory, { recursive: true });
        await writeFile(fileOf(directory, row.id), bytes);
      } else {
        await db.insert(photoBlobs).values({ photoId: row.id, data: Buffer.from(bytes) });
      }
      return row.id;
    },

    async load(photoId: string): Promise<{ bytes: Buffer; contentType: string } | null> {
      const row = first(
        await db
          .select()
          .from(photos)
          .where(eq(photos.id, photoId))
          .limit(1)
      );
      if (!row) return null;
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
  };
}

export type PhotoStore = ReturnType<typeof createPhotoStore>;
