import { Appearance } from "react-native";
import { storage } from "@/lib/storage/mmkv";

const lightColors = {
  base: [255, 255, 255],
  primary: [59, 130, 246],
  primaryLight: [191, 219, 254],
  background: [249, 250, 251],
  foreground: [3, 7, 18],
  muted: [243, 244, 246],
  mutedForeground: [107, 114, 128],
  secondary: [229, 231, 235],
  destructive: [239, 68, 68],
  calorie: [3, 7, 18],
  carb: [234, 179, 8],
  protein: [239, 68, 68],
  fat: [16, 185, 129],
  health: [34, 197, 94],
  fiber: [249, 115, 22],
  sugar: [236, 72, 153],
  sodium: [6, 182, 212],
  red: [239, 68, 68],
  orange: [249, 115, 22],
  amber: [245, 158, 11],
  yellow: [234, 179, 8],
  lime: [132, 204, 22],
  green: [34, 197, 94],
  emerald: [16, 185, 129],
  teal: [20, 184, 166],
  cyan: [6, 182, 212],
  sky: [14, 165, 233],
  blue: [59, 130, 246],
  indigo: [99, 102, 241],
  violet: [139, 92, 246],
  purple: [168, 85, 247],
  fuchsia: [217, 70, 239],
  pink: [236, 72, 153],
  rose: [244, 63, 94],
} as const;

const darkColors = {
  base: [24, 24, 27],
  primary: [96, 165, 250],
  primaryLight: [30, 58, 138],
  background: [9, 9, 11],
  foreground: [250, 250, 250],
  muted: [39, 39, 42],
  mutedForeground: [161, 161, 170],
  secondary: [39, 39, 42],
  destructive: [239, 68, 68],
  calorie: [250, 250, 250],
  carb: [250, 204, 21],
  protein: [248, 113, 113],
  fat: [52, 211, 153],
  health: [74, 222, 128],
  fiber: [251, 146, 60],
  sugar: [244, 114, 182],
  sodium: [34, 211, 238],
  red: [248, 113, 113],
  orange: [251, 146, 60],
  amber: [251, 191, 36],
  yellow: [250, 204, 21],
  lime: [163, 230, 53],
  green: [74, 222, 128],
  emerald: [52, 211, 153],
  teal: [45, 212, 191],
  cyan: [34, 211, 238],
  sky: [56, 189, 248],
  blue: [96, 165, 250],
  indigo: [129, 140, 248],
  violet: [167, 139, 250],
  purple: [192, 132, 252],
  fuchsia: [232, 121, 249],
  pink: [244, 114, 182],
  rose: [251, 113, 133],
} as const;

const palettes = { light: lightColors, dark: darkColors } as const;

export type ColorScheme = "light" | "dark";
export type ColorName = keyof typeof lightColors;

function resolveInitialScheme(): ColorScheme {
  const stored = storage.getString("theme_preference");
  if (stored === "light" || stored === "dark") return stored;
  return Appearance.getColorScheme() ?? "light";
}

let _scheme: ColorScheme = resolveInitialScheme();

export function setGlobalScheme(scheme: ColorScheme) {
  _scheme = scheme;
}

export function getGlobalScheme(): ColorScheme {
  return _scheme;
}

export default function getColor(
  name: ColorName,
  opacity?: number,
  scheme?: ColorScheme,
) {
  "worklet";
  const s = scheme ?? _scheme;
  const color = palettes[s][name];

  if (opacity !== undefined) {
    return `rgba(${color.join(", ")}, ${opacity})`;
  }

  return `rgb(${color.join(", ")})`;
}
