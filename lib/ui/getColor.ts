import { Appearance } from "react-native";
import { storage } from "@/lib/storage/mmkv";
import { palettes, type ColorName, type ColorScheme } from "./theme";

export type { ColorName, ColorScheme };

function resolveInitialScheme(): ColorScheme {
  const stored = storage.getString("theme_preference");
  if (stored === "light" || stored === "dark") return stored;
  return Appearance.getColorScheme() ?? "light";
}

let _scheme: ColorScheme = resolveInitialScheme();

/**
 * `getColor` is a worklet, and the worklets transform captures module-level
 * variables by value when the module loads — so it would never see a later
 * `_scheme` change. A property on `globalThis` is read live on the JS thread.
 */
type SchemeGlobal = { __flowColorScheme?: ColorScheme };
(globalThis as SchemeGlobal).__flowColorScheme = _scheme;

export function setGlobalScheme(scheme: ColorScheme) {
  _scheme = scheme;
  (globalThis as SchemeGlobal).__flowColorScheme = scheme;
}

export function getGlobalScheme(): ColorScheme {
  return (globalThis as SchemeGlobal).__flowColorScheme ?? _scheme;
}

export default function getColor(
  name: ColorName,
  opacity?: number,
  scheme?: ColorScheme,
) {
  "worklet";
  // UI-thread callers fall back to the captured startup scheme; pass `scheme`.
  const s = scheme ?? (globalThis as SchemeGlobal).__flowColorScheme ?? _scheme;
  const color = palettes[s][name];

  if (opacity !== undefined) {
    return `rgba(${color.join(", ")}, ${opacity})`;
  }

  return `rgb(${color.join(", ")})`;
}
