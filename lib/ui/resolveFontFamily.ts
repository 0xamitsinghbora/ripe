import { Platform, TextStyle } from "react-native";
import { fontFamilyFor, type FontRole } from "./fonts";

/**
 * Latin text uses the brand families from lib/ui/fonts (each weight is its
 * own family). Scripts those fonts don't cover fall back per glyph to the
 * system font; RTL scripts get an explicit system family below.
 */

function normalizeWeight(
  w?: TextStyle["fontWeight"]
): 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 {
  if (!w) {
    return 400;
  }
  const n = typeof w === "string" ? parseInt(w, 10) : (w as number);
  if (n >= 900) return 900;
  if (n >= 800) return 800;
  if (n >= 700) return 700;
  if (n >= 600) return 600;
  if (n >= 500) return 500;
  if (n >= 400) return 400;
  if (n >= 300) return 300;
  if (n >= 200) return 200;
  return 100;
}

type Params = {
  weight?: TextStyle["fontWeight"];
  style?: TextStyle["fontStyle"];
  language?: string;
  isRTL?: boolean;
  role?: FontRole;
};

export default function resolveFontFamily({
  weight,
  language,
  isRTL,
  role = "text",
}: Params) {
  const normalizedWeight = normalizeWeight(weight);

  // Bidirectional RTL font resolution for Arabic, Persian, and Hebrew
  if (isRTL || language === "ar" || language === "fa" || language === "he") {
    if (Platform.OS === "ios") {
      const isBold = normalizedWeight >= 700;
      if (language === "he") {
        return isBold ? "ArialHebrew-Bold" : "Arial Hebrew";
      }
      return isBold ? "GeezaPro-Bold" : "Geeza Pro";
    }
    // Android system typography provides native Noto Sans Arabic / Hebrew
    return "sans-serif";
  }

  return fontFamilyFor(role, normalizedWeight);
}
