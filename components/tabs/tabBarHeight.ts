import { useSyncExternalStore } from "react";

/** A measured height that other parts of the screen lay themselves out around. */
function heightStore() {
  let height = 0;
  const listeners = new Set<() => void>();
  return {
    set: (next: number): void => {
      if (next === height) return;
      height = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    get: () => height,
  };
}

const row = heightStore();
const dock = heightStore();

/** The row of tabs, bottom inset included. */
export const setTabRowHeight = row.set;
/** The capture bar, and the workout in progress when there is one, above the tabs. */
export const setCaptureDockHeight = dock.set;

export function useTabRowHeight(): number {
  return useSyncExternalStore(row.subscribe, row.get);
}

export function useCaptureDockHeight(): number {
  return useSyncExternalStore(dock.subscribe, dock.get);
}

/** Everything at the bottom of a tab screen; 0 until it's measured. */
export function useTabBarHeight(): number {
  return useTabRowHeight() + useCaptureDockHeight();
}
