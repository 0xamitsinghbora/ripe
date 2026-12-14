import { useSyncExternalStore } from "react";

/**
 * The Android tab bar's measured height, mini workout bar included, so
 * things floating over the tabs (the coach) can sit just above it.
 */
let height = 0;
const listeners = new Set<() => void>();

export function setTabBarHeight(next: number): void {
  if (next === height) return;
  height = next;
  for (const listener of listeners) listener();
}

export function useTabBarHeight(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => height
  );
}
