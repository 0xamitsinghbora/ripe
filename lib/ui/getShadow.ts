import type { ViewStyle } from "react-native";
import { shadowLevels } from "./theme";

/**
 * Surfaces are separated from the background by tone, not shadow. Use
 * `floating` (FAB, toasts, mini bars) or `overlay` (popovers, menus) for things
 * that sit above content. The t-shirt sizes are legacy aliases.
 */
type ShadowSize = "card" | "floating" | "overlay" | "xs" | "sm" | "md" | "lg" | "xl" | "2xl";

type ShadowOptions = {
  opacity?: number;
  inverted?: boolean;
};

const legacyAliases = {
  xs: shadowLevels.card,
  sm: { offsetX: 0, offsetY: 2, blurRadius: 4, spreadDistance: 0, opacity: 0.05 },
  md: { offsetX: 0, offsetY: 4, blurRadius: 6, spreadDistance: 0, opacity: 0.05 },
  lg: { offsetX: 0, offsetY: 8, blurRadius: 12, spreadDistance: 0, opacity: 0.05 },
  xl: { offsetX: 0, offsetY: 12, blurRadius: 20, spreadDistance: 0, opacity: 0.05 },
  "2xl": { offsetX: 0, offsetY: 16, blurRadius: 24, spreadDistance: 0, opacity: 0.05 },
} as const;

const shadowMap = {
  ...shadowLevels,
  ...legacyAliases,
} as const;

export default function getShadow(
  size: ShadowSize,
  options: ShadowOptions = {}
): Pick<ViewStyle, "boxShadow"> {
  const { offsetX, offsetY, blurRadius, spreadDistance, opacity: defaultOpacity } = shadowMap[size];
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
