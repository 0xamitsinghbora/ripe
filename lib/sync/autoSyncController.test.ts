import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createAutoSyncController } from "./autoSyncController";

describe("cloud auto-sync controller", () => {
  test("ignores unrelated keys and skips sync when signed out", async () => {
    let pushes = 0;
    let signedIn = false;
    const controller = createAutoSyncController({
      delayMs: 10,
      shouldSync: () => signedIn,
      push: () => {
        pushes += 1;
        return Promise.resolve();
      },
    });

    controller.notifyKeyChanged("unrelated_key");
    controller.notifyKeyChanged("meals");
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(pushes, 0);

    signedIn = true;
    controller.notifyKeyChanged("unrelated_key");
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(pushes, 0);
    controller.dispose();
  });

  test("debounces rapid synced-key edits into a single push and swallows push errors", async () => {
    let pushes = 0;
    const controller = createAutoSyncController({
      delayMs: 25,
      shouldSync: () => true,
      push: () => {
        pushes += 1;
        if (pushes === 1) return Promise.reject(new Error("offline"));
        return Promise.resolve();
      },
    });

    controller.notifyKeyChanged("meals");
    controller.notifyKeyChanged("meal_items");
    controller.notifyKeyChanged("workout_history");
    await new Promise((r) => setTimeout(r, 55));
    assert.equal(pushes, 1);

    controller.notifyKeyChanged("profile");
    await controller.flush();
    assert.equal(pushes, 2);
    controller.dispose();
  });
});
