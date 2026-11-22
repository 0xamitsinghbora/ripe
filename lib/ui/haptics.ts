import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

/**
 * Haptic vocabulary — every touch answers back (todo/UI-PLAN.md §3.4).
 *
 * - selection: segmented control, picker tick, day selector
 * - light:     primary button press, tab switch
 * - success:   meal logged, set completed, workout finished, target hit
 * - warning:   destructive confirm
 */
const enabled = Platform.OS === "ios" || Platform.OS === "android";

function run(fn: () => Promise<void>) {
  if (!enabled) return;
  fn().catch(() => undefined);
}

export const haptic = {
  selection: () => {
    run(() => Haptics.selectionAsync());
  },
  light: () => {
    run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
  },
  medium: () => {
    run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
  },
  success: () => {
    run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
  },
  warning: () => {
    run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
  },
};
