import { MMKV } from "react-native-mmkv";

/** The app's local store. Synced keys are listed in lib/sync/adapters.ts. */
export const storage = new MMKV();

/**
 * Calls `onChange` whenever `key` is written or deleted, by anyone: this
 * screen, a repository, or the sync engine applying a change from another
 * device. Returns the unsubscribe function.
 *
 * State held in React (the workout contexts) must follow storage through
 * this; otherwise a pulled change is overwritten by the next local save.
 */
export function subscribeToKey(key: string, onChange: () => void): () => void {
  const listener = storage.addOnValueChangedListener((changed) => {
    if (changed === key) onChange();
  });
  return () => { listener.remove(); };
}
