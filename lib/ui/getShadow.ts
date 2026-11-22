import type { ViewStyle } from "react-native";

/**
 * Surfaces are separated from the background by color, not shadow. Use
 * `floating` (FAB, toasts, mini bars) or `overlay` (popovers, menus) for things
 * that sit above content. The t-shirt sizes are legacy.
 */
type ShadowSize = "floating" | "overlay" | "xs" | "sm" | "md" | "lg" | "xl" | "2xl";

type ShadowOptions = {
  opacity?: number;
  inverted?: boolean;
};

export default function getShadow(
  size: ShadowSize,
  options: ShadowOptions = {}
): Pick<ViewStyle, "boxShadow"> {
  const shadowMap = {
    floating: { offsetX: 0, offsetY: 6, blurRadius: 16, spreadDistance: 0 },
    overlay: { offsetX: 0, offsetY: 12, blurRadius: 32, spreadDistance: 0 },
    xs: { offsetX: 0, offsetY: 1, blurRadius: 2, spreadDistance: 0 },
    sm: { offsetX: 0, offsetY: 2, blurRadius: 4, spreadDistance: 0 },
    md: { offsetX: 0, offsetY: 4, blurRadius: 6, spreadDistance: 0 },
    lg: { offsetX: 0, offsetY: 8, blurRadius: 12, spreadDistance: 0 },
    xl: { offsetX: 0, offsetY: 12, blurRadius: 20, spreadDistance: 0 },
    "2xl": { offsetX: 0, offsetY: 16, blurRadius: 24, spreadDistance: 0 },
  };

  const defaultOpacity = size === "floating" ? 0.14 : size === "overlay" ? 0.18 : 0.05;
  const { opacity = defaultOpacity, inverted = false } = options;

  const { offsetX, offsetY, blurRadius, spreadDistance } = shadowMap[size];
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
