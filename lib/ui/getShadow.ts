import type { ViewStyle } from "react-native";
import { shadowLevels } from "./theme";

/**
 * Surfaces are separated from the background by tone, not shadow. Use
 * `floating` (FAB, toasts, mini bars) or `overlay` (popovers, menus) for things
 * that sit above content.
 */
type ShadowSize = keyof typeof shadowLevels;

type ShadowOptions = {
  opacity?: number;
  inverted?: boolean;
};

export default function getShadow(
  size: ShadowSize,
  options: ShadowOptions = {}
): Pick<ViewStyle, "boxShadow"> {
  const { offsetX, offsetY, blurRadius, spreadDistance, opacity: defaultOpacity } = shadowLevels[size];
  const { opacity = defaultOpacity, inverted = false } = options;
  const resolvedOffsetY = inverted ? -offsetY : offsetY;

  return {
    boxShadow: [
      {
        offsetX,
        offsetY: resolvedOffsetY,
        blurRadius,
        spreadDistance,
        color: `rgba(0, 0, 0, ${opacity})`,
      },
    ],
  };
}
