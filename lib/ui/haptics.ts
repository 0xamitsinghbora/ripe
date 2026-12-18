import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import { getHapticsEnabled } from "@/lib/db/repositories/settingsRepository";

/**
 * Haptic vocabulary — every touch answers back.
 *
 * - selection: segmented control, picker tick, day selector
 * - light:     primary button press, tab switch
 * - success:   meal logged, set completed, workout finished, target hit
 * - warning:   destructive confirm
 *
 * Silent when the user turned haptics off in Appearance.
 */
const enabled = Platform.OS === "ios" || Platform.OS === "android";

function run(fn: () => Promise<void>) {
  if (!enabled || !getHapticsEnabled()) return;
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
