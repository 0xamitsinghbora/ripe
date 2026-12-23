import { WEEK_MS } from "@/shared/math";

export const MEAL_PHOTO_RETENTION_MS = WEEK_MS;

export type PruneMealPhotosDeps = {
  clearExpired?: (cutoffMs: number) => { clearedUris: string[]; clearedCount: number };
  deleteFile?: (uri: string) => void;
  deleteOrphansOlderThan?: (cutoffMs: number) => number;
};

function defaultClearExpired(cutoffMs: number): { clearedUris: string[]; clearedCount: number } {
  // Lazy require keeps this module runnable under Node tests without react-native-mmkv.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const repo = require("../db/repositories/mealRepository") as typeof import("../db/repositories/mealRepository");
  return repo.clearExpiredMealPhotos(cutoffMs);
}

function defaultDeleteFile(uri: string): void {
  // Lazy require avoids importing native expo-file-system during Node unit tests.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const img = require("../image/persistMealImage") as typeof import("../image/persistMealImage");
  img.deleteLocalMealImage(uri);
}

function defaultDeleteOrphansOlderThan(cutoffMs: number): number {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require("expo-file-system") as typeof import("expo-file-system");
    const dir = new fs.Directory(fs.Paths.document, "meals");
    if (!dir.exists) return 0;
    let removed = 0;
    for (const entry of dir.list()) {
      if (!(entry instanceof fs.File)) continue;
      const modified = entry.modificationTime;
      if (typeof modified === "number" && modified > 0 && modified < cutoffMs) {
        entry.delete();
        removed++;
      }
    }
    return removed;
  } catch {
    return 0;
  }
}

/**
 * Deletes local meal photos older than 7 days (`MEAL_PHOTO_RETENTION_MS`) and
 * strips stale `photoUri` / `photoId` pointers from meal records while keeping
 * all nutrition and macro history intact.
 */
export function pruneExpiredMealPhotos(
  nowMs = Date.now(),
  deps: PruneMealPhotosDeps = {},
): { clearedCount: number; deletedFiles: number } {
  const cutoffMs = nowMs - MEAL_PHOTO_RETENTION_MS;
  const clearExpired = deps.clearExpired ?? defaultClearExpired;
  const deleteFile = deps.deleteFile ?? defaultDeleteFile;
  const deleteOrphans = deps.deleteOrphansOlderThan ?? defaultDeleteOrphansOlderThan;

  const { clearedUris, clearedCount } = clearExpired(cutoffMs);
  let deletedFiles = 0;
  for (const uri of clearedUris) {
    try {
      deleteFile(uri);
      deletedFiles++;
    } catch {
      // Ignore missing or locked files.
    }
  }
  deletedFiles += deleteOrphans(cutoffMs);
  return { clearedCount, deletedFiles };
}
