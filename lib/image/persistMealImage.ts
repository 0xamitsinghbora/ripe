import { Directory, File, Paths } from "expo-file-system";

/**
 * Copies a (usually cache-directory) meal photo into permanent app storage so
 * it survives cache eviction / restarts. Returns the persisted file URI.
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
