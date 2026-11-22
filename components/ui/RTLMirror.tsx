import type { ReactNode } from "react";
import { I18nManager, View } from "react-native";

const mirrored = { transform: [{ scaleX: -1 as const }] };

/**
 * Mirrors directional glyphs (chevrons, arrows) in RTL. Wrap the icon rather
 * than styling the SVG: a transform style on a lucide icon makes it vanish on
 * Android.
 */
export default function RTLMirror({ children }: { children: ReactNode }) {
  if (!I18nManager.isRTL) return children;
  return <View style={mirrored}>{children}</View>;
}
