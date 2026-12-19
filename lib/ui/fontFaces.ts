import type { TextStyle } from "react-native";

/** The four Plus Jakarta Sans faces the app loads (see `fontAssets` in ./fonts). */
export const FONT_FACES = [
  "PlusJakartaSans_500Medium",
  "PlusJakartaSans_600SemiBold",
  "PlusJakartaSans_700Bold",
  "PlusJakartaSans_800ExtraBold",
] as const;
export type FontFace = (typeof FONT_FACES)[number];

/** Kept so callers compile; both roles now use the same family. */
export type FontRole = "display" | "text";

/** Font family at a numeric weight (custom fonts encode weight in the family). No italic. */
export function fontFamilyFor(_role: FontRole, weight: number, _style?: TextStyle["fontStyle"]): FontFace {
  if (weight >= 800) return "PlusJakartaSans_800ExtraBold";
  if (weight >= 700) return "PlusJakartaSans_700Bold";
  if (weight >= 600) return "PlusJakartaSans_600SemiBold";
  return "PlusJakartaSans_500Medium";
}
