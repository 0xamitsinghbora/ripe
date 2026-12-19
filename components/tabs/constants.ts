import { space } from "@/lib/ui/tokens";
import { useCaptureDockHeight } from "./tabBarHeight";

/**
 * Bottom padding for a tab screen's scroll content. On Android the tab bar is
 * in layout flow and leaves room for the capture bar, so this is breathing
 * room. iOS insets scroll views for its own tab bar only, so the capture bar
 * above it is added here.
 */
export function useTabScreenBottomInset(extra: number = space["3xl"]): number {
  const dock = useCaptureDockHeight();
  return process.env.EXPO_OS === "android" ? extra : extra + dock;
}
