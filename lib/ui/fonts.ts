import {
  InstrumentSerif_400Regular,
  InstrumentSerif_400Regular_Italic,
} from "@expo-google-fonts/instrument-serif";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import type { TextStyle } from "react-native";
import { typeScale } from "./theme";

/**
 * Two families, two jobs. Instrument Serif carries the editorial voice —
 * screen titles and hero numbers. Inter carries everything you read at size:
 * rows, labels, body copy.
 */
export const fontAssets = {
  InstrumentSerif_400Regular,
  InstrumentSerif_400Regular_Italic,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
};

export type FontRole = "display" | "text";

/** Font family for a role at a numeric weight (custom fonts encode weight in the family). */
export function fontFamilyFor(
  role: FontRole,
  weight: number,
  style?: TextStyle["fontStyle"],
): string {
  if (role === "display") {
    return style === "italic"
      ? "InstrumentSerif_400Regular_Italic"
      : "InstrumentSerif_400Regular";
  }
  if (weight >= 700) return "Inter_700Bold";
  if (weight >= 600) return "Inter_600SemiBold";
  if (weight >= 500) return "Inter_500Medium";
  return "Inter_400Regular";
}

/** Navigation-bar titles: small and functional, so the text family. */
export const navTitleStyle = {
  fontFamily: fontFamilyFor("text", 600),
  fontSize: typeScale.headline.fontSize,
} as const;
