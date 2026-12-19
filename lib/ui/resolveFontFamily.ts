import { TextStyle } from "react-native";
import { fontFamilyFor, type FontRole } from "./fontFaces";

/**
 * Text uses the brand families from lib/ui/fonts (each weight is its own family).
 */

function normalizeWeight(
  w?: TextStyle["fontWeight"]
): 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 {
  if (!w || w === "normal") {
    return 400;
  }
  if (w === "bold") {
    return 700;
  }
  const n = typeof w === "string" ? parseInt(w, 10) : (w as number);
  if (Number.isNaN(n)) return 400;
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
  role?: FontRole;
};

export default function resolveFontFamily({
  weight,
  style,
  role = "text",
}: Params) {
  const normalizedWeight = normalizeWeight(weight);
  return fontFamilyFor(role, normalizedWeight, style);
}
