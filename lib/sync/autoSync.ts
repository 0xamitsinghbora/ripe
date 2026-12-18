import { readAuthSession } from "../auth/sessionStore";
import { storage } from "../storage/mmkv";
import { createAutoSyncController } from "./autoSyncController";
import { pushCloudSync } from "./cloudSync";
import { hasLocalProfileOnboarded, readSyncOwnerUserId } from "./syncPayload";

const DEFAULT_SYNC_DEBOUNCE_MS = 5_000;

/** Subscribes to synced MMKV keys and debounces automatic cloud backup uploads. */
export function startCloudAutoSync(delayMs = DEFAULT_SYNC_DEBOUNCE_MS): () => void {
  const controller = createAutoSyncController({
    delayMs,
    shouldSync: () => {
      const session = readAuthSession(storage);
      if (!session?.token || !hasLocalProfileOnboarded(storage)) return false;
      const owner = readSyncOwnerUserId(storage);
      return !owner || owner === session.user.id;
    },
    push: pushCloudSync,
  });

  const listener = storage.addOnValueChangedListener((changedKey) => {
    controller.notifyKeyChanged(changedKey);
  });

  return () => {
    listener.remove();
    controller.dispose();
  };
}
