import * as FileSystem from "expo-file-system/legacy";

/**
 * Copies a (usually cache-directory) meal photo into permanent app storage so
 * it survives cache eviction / restarts. Returns the persisted file URI.
 */
export default async function persistMealImage(
  uri: string,
  mealId: string
): Promise<string> {
  const dir = `${FileSystem.documentDirectory}meals/`;
  try {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  } catch {
    // Directory already exists.
  }
  const dest = `${dir}${mealId}.jpg`;
  await FileSystem.copyAsync({ from: uri, to: dest });
  return dest;
}
