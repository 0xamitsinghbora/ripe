import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { MEAL_PHOTO_RETENTION_MS, pruneExpiredMealPhotos } from "./pruneExpiredMealPhotos";

describe("pruneExpiredMealPhotos", () => {
  test("passes 7-day cutoff, deletes expired URIs and cleans orphans", () => {
    const now = 1_700_000_000_000;
    let receivedCutoff = 0;
    let orphanCutoff = 0;
    const deleted: string[] = [];

    const result = pruneExpiredMealPhotos(now, {
      clearExpired(cutoffMs) {
        receivedCutoff = cutoffMs;
        return { clearedUris: ["file:///meals/old-1.jpg", "file:///meals/old-2.jpg"], clearedCount: 2 };
      },
      deleteFile(uri) {
        deleted.push(uri);
      },
      deleteOrphansOlderThan(cutoffMs) {
        orphanCutoff = cutoffMs;
        return 1;
      },
    });

    assert.equal(receivedCutoff, now - MEAL_PHOTO_RETENTION_MS);
    assert.equal(orphanCutoff, now - MEAL_PHOTO_RETENTION_MS);
    assert.equal(MEAL_PHOTO_RETENTION_MS, 7 * 24 * 60 * 60 * 1000);
    assert.deepEqual(deleted, ["file:///meals/old-1.jpg", "file:///meals/old-2.jpg"]);
    assert.equal(result.clearedCount, 2);
    assert.equal(result.deletedFiles, 3);
  });
});
