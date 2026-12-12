import { useSafeAreaInsets } from "react-native-safe-area-context";
import { space } from "@/lib/ui/tokens";

/** Size of the floating + button (and the tab pill height). */
export const FAB_SIZE = 60;
/** Space between screen content and the tab bar row. */
export const TAB_BAR_PADDING_TOP = space.sm;

/** Height of the Material bottom navigation bar on Android (dp, without the system inset). */
export const ANDROID_TAB_BAR_HEIGHT = 84;

/**
 * Bottom padding for a tab screen's scroll content. On Android the native tab
 * bar is drawn over the full-height screen, so without this the last ~100dp of
 * every tab is unreachable. iOS insets the scroll view automatically.
 */
export function useTabScreenBottomInset(extra: number = space["2xl"]): number {
  const insets = useSafeAreaInsets();
  return process.env.EXPO_OS === "android" ? insets.bottom + ANDROID_TAB_BAR_HEIGHT + extra : extra;
}
