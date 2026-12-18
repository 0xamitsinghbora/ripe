import { Appearance } from "react-native";
import { storage } from "@/lib/storage/mmkv";
import { palettes, type ColorName, type ColorScheme } from "./theme";

export type { ColorName, ColorScheme };

function resolveInitialScheme(): ColorScheme {
  const stored = storage.getString("theme_preference");
  if (stored === "light" || stored === "dark") return stored;
  if (stored === "system") return Appearance.getColorScheme() ?? "dark";
  return "dark";
}

export default function getColor(
  name: ColorName,
  opacity?: number,
  scheme: ColorScheme = resolveInitialScheme(),
) {
  "worklet";
  const color = palettes[scheme][name];

  if (opacity !== undefined) {
    return `rgba(${color.join(", ")}, ${opacity})`;
  }

  return `rgb(${color.join(", ")})`;
}
