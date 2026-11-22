import { Appearance } from "react-native";
import { storage } from "@/lib/storage/mmkv";

/**
 * Color tokens. Monochrome base (Cal AI-style): neutrals do the work, the only
 * hues are the three macros and status colors. See todo/UI-PLAN.md §3.1.
 *
 * Use the semantic names in new code. The legacy names at the bottom of each
 * palette are aliases kept so existing screens keep working while they are
 * migrated — don't use them in new code.
 */

type RGB = readonly [number, number, number];

type Semantic = {
  /** Screen background. */
  bg: RGB;
  /** Grouped sections, cards, sheets. */
  surface: RGB;
  /** Floating elements, popovers. */
  surfaceRaised: RGB;
  /** Progress tracks, input backgrounds, chips, secondary buttons. */
  fill: RGB;
  /** Hairlines and outlines. */
  border: RGB;
  text: RGB;
  textSecondary: RGB;
  textTertiary: RGB;
  /** The one interactive color: black in light, white in dark. Primary CTAs. */
  accent: RGB;
  /** Text/icons on `accent`. */
  onAccent: RGB;
  /** Text/icons on saturated colors (success, danger, macros) — always white. */
  onColor: RGB;
  protein: RGB;
  carbs: RGB;
  fat: RGB;
  success: RGB;
  warning: RGB;
  danger: RGB;
  /** Secondary data hue (drop sets, secondary chart series). */
  info: RGB;
  /** Scheme-independent white — camera overlays, media scrims. */
  white: RGB;
  /** Scheme-independent black — scrims, shadows. */
  black: RGB;
};

const light: Semantic = {
  bg: [244, 244, 242],
  surface: [255, 255, 255],
  surfaceRaised: [255, 255, 255],
  fill: [235, 235, 232],
  border: [226, 226, 223],
  text: [14, 14, 16],
  textSecondary: [108, 108, 114],
  textTertiary: [163, 163, 168],
  accent: [14, 14, 16],
  onAccent: [255, 255, 255],
  onColor: [255, 255, 255],
  protein: [229, 96, 77],
  carbs: [227, 160, 58],
  fat: [74, 134, 224],
  success: [47, 157, 106],
  warning: [212, 138, 30],
  danger: [214, 69, 59],
  info: [124, 107, 214],
  white: [255, 255, 255],
  black: [0, 0, 0],
};

const dark: Semantic = {
  bg: [0, 0, 0],
  surface: [20, 20, 22],
  surfaceRaised: [30, 30, 33],
  fill: [36, 36, 39],
  border: [44, 44, 48],
  text: [244, 244, 245],
  textSecondary: [156, 156, 163],
  textTertiary: [95, 95, 102],
  accent: [244, 244, 245],
  onAccent: [14, 14, 16],
  onColor: [255, 255, 255],
  protein: [240, 122, 104],
  carbs: [240, 182, 90],
  fat: [107, 158, 236],
  success: [76, 195, 138],
  warning: [232, 164, 67],
  danger: [239, 106, 96],
  info: [150, 135, 232],
  white: [255, 255, 255],
  black: [0, 0, 0],
};

/** Legacy names → semantic tokens. Delete entries as call sites migrate. */
function withLegacy(p: Semantic) {
  return {
    ...p,
    base: p.surface,
    background: p.bg,
    foreground: p.text,
    muted: p.fill,
    mutedForeground: p.textSecondary,
    secondary: p.border,
    primary: p.accent,
    primaryLight: p.fill,
    destructive: p.danger,
    calorie: p.text,
    carb: p.carbs,
    health: p.success,
    fiber: p.success,
    sugar: p.warning,
    sodium: p.textSecondary,
    // Former Tailwind rainbow, folded into the semantic palette.
    red: p.danger,
    rose: p.danger,
    orange: p.warning,
    amber: p.warning,
    yellow: p.carbs,
    lime: p.success,
    green: p.success,
    emerald: p.success,
    teal: p.success,
    cyan: p.fat,
    sky: p.fat,
    blue: p.fat,
    indigo: p.info,
    violet: p.info,
    purple: p.info,
    fuchsia: p.protein,
    pink: p.protein,
  };
}

const palettes = { light: withLegacy(light), dark: withLegacy(dark) } as const;

export type ColorScheme = "light" | "dark";
export type ColorName = keyof (typeof palettes)["light"];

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
