/**
 * Right-to-Left (RTL) Layout & Typography Engine
 *
 * Configures React Native I18nManager and provides bidirectional layout,
 * transformation, and typographic utilities for Arabic (ar), Hebrew (he), and Persian (fa).
 */

import { DimensionValue, I18nManager, TextStyle, ViewStyle } from "react-native";
import { type SupportedLanguage, SUPPORTED_LANGUAGES } from "./types";

// Always allow React Native to render RTL layouts
try {
  I18nManager.allowRTL(true);
} catch {
  // Defensive guard in SSR / test environments
}

export const RTL_LANGUAGES = new Set<string>(["ar", "he", "fa", "ur", "yi"]);

/**
 * Checks whether a language code corresponds to a Right-to-Left script.
 */
export function isRTLLanguage(languageCode?: string): boolean {
  if (!languageCode) return false;
  const normalized = languageCode.toLowerCase().split(/[-_]/)[0];
  return RTL_LANGUAGES.has(normalized);
}

/**
 * Synchronizes React Native's native I18nManager with the app's resolved direction.
 */
export function syncI18nRTL(isRTL: boolean): void {
  try {
    I18nManager.allowRTL(true);
    if (I18nManager.isRTL !== isRTL) {
      I18nManager.forceRTL(isRTL);
    }
  } catch {
    // Fail-safe in non-native / test environments
  }
}

/**
 * Returns dynamic style transformation for mirroring navigation chevrons,
 * progress rings, and directional arrows in RTL mode.
 */
export function getRTLTransform(isRTL = false): { transform: [{ scaleX: number }] } | undefined {
  if (!isRTL) return undefined;
  return { transform: [{ scaleX: -1 }] };
}

/**
 * Logical flex direction helper for rows that must reverse in RTL mode.
 */
export function getRTLFlexDirection(
  isRTL = false,
  defaultDirection: "row" | "column" = "row"
): "row" | "row-reverse" | "column" {
  if (defaultDirection === "column") return "column";
  return isRTL ? "row-reverse" : "row";
}

/**
 * Logical text alignment helper ensuring text flows from the appropriate edge.
 */
export function getRTLTextAlign(
  isRTL = false,
  defaultAlign: "left" | "right" | "center" = "left"
): "left" | "right" | "center" {
  if (defaultAlign === "center") return "center";
  if (!isRTL) return defaultAlign;
  return defaultAlign === "left" ? "right" : "left";
}

/**
 * Returns typographic properties for proper rendering of Arabic, Hebrew, and Persian
 * character glyphs, diacritics (tashkeel), and niqqud.
 */
export function getRTLTextStyle(isRTL = false): TextStyle {
  if (!isRTL) return { writingDirection: "ltr" };
  return {
    writingDirection: "rtl",
    textAlign: "right",
  };
}

/**
 * Logical margin conversion helper mapping LTR margins to logical margins.
 */
export function toLogicalMargins(style: {
  marginLeft?: DimensionValue;
  marginRight?: DimensionValue;
}): ViewStyle {
  const result: ViewStyle = {};
  if (style.marginLeft !== undefined) {
    result.marginStart = style.marginLeft;
  }
  if (style.marginRight !== undefined) {
    result.marginEnd = style.marginRight;
  }
  return result;
}
