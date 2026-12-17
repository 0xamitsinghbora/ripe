import { Directory, File, Paths } from "expo-file-system";
import { MEAL_PHOTO_RETENTION_MS } from "../meal/pruneExpiredMealPhotos";

export { MEAL_PHOTO_RETENTION_MS };

/**
 * Copies a (usually cache-directory) meal photo into local app storage
 * (retained up to 7 days) so retries survive cache eviction. Returns the file URI.
 */
export default function persistMealImage(
  uri: string,
  mealId: string
): Promise<string> {
  const dir = new Directory(Paths.document, "meals");
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  const dest = new File(dir, `${mealId}.jpg`);
  if (dest.exists) {
    dest.delete();
  }
  new File(uri).copy(dest);
  return Promise.resolve(dest.uri);
}

/** Deletes a locally stored meal photo if present. */
export function deleteLocalMealImage(uri?: string | null): void {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Best-effort cleanup.
  }
}
