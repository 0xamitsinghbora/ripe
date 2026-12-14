import {
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
} from "@expo-google-fonts/bricolage-grotesque";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import { typeScale } from "./theme";

/**
 * Two families, two jobs. Bricolage Grotesque carries the voice — screen
 * titles and hero numbers — so the app doesn't read as stock Roboto. Inter
 * carries everything you read at size: rows, labels, body copy.
 */
export const fontAssets = {
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
};

export type FontRole = "display" | "text";

/** Font family for a role at a numeric weight (custom fonts encode weight in the family). */
export function fontFamilyFor(role: FontRole, weight: number): string {
  if (role === "display") {
    if (weight >= 800) return "BricolageGrotesque_800ExtraBold";
    if (weight >= 700) return "BricolageGrotesque_700Bold";
    return "BricolageGrotesque_600SemiBold";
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
