import { SYNCED_STORAGE_KEYS } from "./syncPayload";

const DEFAULT_SYNC_DEBOUNCE_MS = 5_000;
const SYNCED_KEY_SET = new Set<string>(SYNCED_STORAGE_KEYS);

export type AutoSyncController = {
  notifyKeyChanged: (key: string) => void;
  flush: () => Promise<void>;
  dispose: () => void;
};

/**
 * Debounced controller that pushes changed MMKV sections when signed in and onboarded.
 * Rejections from `push` are swallowed so offline edits never surface unhandled rejections.
 */
export function createAutoSyncController(options: {
  shouldSync: () => boolean;
  push: () => Promise<unknown>;
  delayMs?: number;
}): AutoSyncController {
  const delayMs = options.delayMs ?? DEFAULT_SYNC_DEBOUNCE_MS;
  const state = {
    timer: null as ReturnType<typeof setTimeout> | null,
    inFlight: null as Promise<void> | null,
    pendingAgain: false,
    disposed: false,
  };

  const runPush = async (): Promise<void> => {
    if (state.disposed || !options.shouldSync()) return;
    if (state.inFlight) {
      state.pendingAgain = true;
      return state.inFlight;
    }
    state.inFlight = (async () => {
      try {
        await options.push();
      } catch {
        // Offline or server unavailable; hashes stay unchanged so the next edit retries.
      } finally {
        state.inFlight = null;
        if (state.pendingAgain) {
          state.pendingAgain = false;
          void runPush();
        }
      }
    })();
    return state.inFlight;
  };

  const notifyKeyChanged = (key: string): void => {
    if (state.disposed || !SYNCED_KEY_SET.has(key) || !options.shouldSync()) return;
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(() => {
      state.timer = null;
      void runPush();
    }, delayMs);
  };

  const flush = async (): Promise<void> => {
    if (state.timer) {
      clearTimeout(state.timer);
      state.timer = null;
    }
    await runPush();
  };

  const dispose = (): void => {
    state.disposed = true;
    state.pendingAgain = false;
    if (state.timer) {
      clearTimeout(state.timer);
      state.timer = null;
    }
  };

  return { notifyKeyChanged, flush, dispose };
}
