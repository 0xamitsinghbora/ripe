import type { ViewStyle } from "react-native";

/**
 * Central design token theme for Ripe — the single source of truth extending
 * our React Native `StyleSheet` styling system.
 *
 * Palette: calm warm stone (light) and deep charcoal (dark) surfaces with one
 * restrained sage-green accent (`#2E6F56` / `#5EB890`), nutrition macro hues,
 * and muted semantic statuses. Zero purple/cyan AI gradients or harsh borders.
 */

export type RGB = readonly [number, number, number];

export type SemanticColors = {
  /** Screen canvas background. */
  bg: RGB;
  /** Grouped sections, cards, sheets. */
  surface: RGB;
  /** Floating elements, popovers, selected surfaces. */
  surfaceRaised: RGB;
  /** Progress tracks, input backgrounds, chips, secondary buttons. */
  fill: RGB;
  /** Subtle hairlines and inset separators. */
  border: RGB;
  /** Primary readable foreground. */
  text: RGB;
  /** Supporting labels and metadata. */
  textSecondary: RGB;
  /** Muted hints, placeholders, inactive icons. */
  textTertiary: RGB;
  /** Restrained brand accent for primary interactive highlights and active states. */
  accent: RGB;
  /** Soft tinted surface derived from `accent` for quiet banners and badges. */
  accentSoft: RGB;
  /** Foreground text/icons rendered on `accent`. */
  onAccent: RGB;
  /** Foreground text/icons rendered on saturated semantic fills (always white). */
  onColor: RGB;
  /** Nutrition macro series. */
  protein: RGB;
  carbs: RGB;
  fat: RGB;
  /** Semantic status tones. */
  success: RGB;
  warning: RGB;
  danger: RGB;
  /** Calm slate-blue for secondary data series (drop sets, secondary charts). */
  info: RGB;
  /** Scheme-independent white — camera overlays, media scrims. */
  white: RGB;
  /** Scheme-independent black — scrims, shadows. */
  black: RGB;
};

const light: SemanticColors = {
  bg: [246, 246, 243], // #F6F6F3 warm oat/stone
  surface: [255, 255, 255], // #FFFFFF
  surfaceRaised: [255, 255, 255], // #FFFFFF
  fill: [236, 237, 233], // #ECEDE9
  border: [226, 228, 222], // #E2E4DE
  text: [20, 23, 21], // #141715
  textSecondary: [101, 106, 102], // #656A66
  textTertiary: [154, 159, 155], // #9A9F9B
  accent: [46, 111, 86], // #2E6F56 restrained sage green
  accentSoft: [234, 243, 239], // #EAF3EF
  onAccent: [255, 255, 255], // #FFFFFF
  onColor: [255, 255, 255], // #FFFFFF
  protein: [209, 86, 68], // #D15644 terracotta coral
  carbs: [204, 142, 46], // #CC8E2E warm ochre
  fat: [72, 126, 196], // #487EC4 calm steel blue
  success: [45, 148, 98], // #2D9462
  warning: [196, 126, 28], // #C47E1C
  danger: [202, 62, 54], // #CA3E36
  info: [74, 118, 168], // #4A76A8 calm slate blue
  white: [255, 255, 255],
  black: [0, 0, 0],
};

const dark: SemanticColors = {
  bg: [12, 13, 12], // #0C0D0C calm charcoal
  surface: [22, 24, 23], // #161817
  surfaceRaised: [32, 35, 33], // #202321
  fill: [38, 41, 39], // #262927
  border: [48, 52, 49], // #303431
  text: [244, 245, 243], // #F4F5F3
  textSecondary: [156, 162, 158], // #9CA29E
  textTertiary: [96, 102, 98], // #606662
  accent: [94, 184, 144], // #5EB890 soft sage
  accentSoft: [22, 42, 33], // #162A21
  onAccent: [11, 29, 21], // #0B1D15
  onColor: [255, 255, 255], // #FFFFFF
  protein: [235, 118, 100], // #EB7664
  carbs: [232, 174, 78], // #E8AE4E
  fat: [108, 158, 224], // #6C9EE0
  success: [82, 194, 138], // #52C28A
  warning: [228, 162, 62], // #E4A23E
  danger: [234, 102, 94], // #EA665E
  info: [118, 162, 212], // #76A2D4
  white: [255, 255, 255],
  black: [0, 0, 0],
};

export const palettes = { light, dark } as const;

export type ColorScheme = "light" | "dark";
export type ColorName = keyof SemanticColors;

/** Convert an RGB token tuple into a hex string for static APIs (widgets, nav chrome). */
export function rgbToHex(rgb: RGB): string {
  return (
    "#" +
    rgb
      .map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

/** Strict 4pt spacing scale. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  "2xl": 32,
  "3xl": 48,
} as const;

/** Horizontal screen edge padding. */
export const gutter = space.lg;

/** Minimum touch target (dp). */
export const minTouch = 48;

/** Strict corner radius scale. Pair non-capsule radii with `continuousCurve`. */
export const radius = {
  sm: 8, // chips, inputs, icon tiles
  md: 12, // rows, compact controls
  lg: 20, // grouped sections, cards
  xl: 28, // dialogs and bottom sheets
  full: 9999, // pills, avatars, FAB
} as const;

/** Continuous squircle corners for non-capsule rounded surfaces on iOS. */
export const continuousCurve: Pick<ViewStyle, "borderCurve"> = {
  borderCurve: "continuous",
};

export type TypeVariant =
  | "display"
  | "title1"
  | "title2"
  | "headline"
  | "body"
  | "subhead"
  | "caption";

export type TypeStyle = {
  fontSize: number;
  lineHeight: number;
  fontWeight: "400" | "500" | "600" | "700";
  letterSpacing?: number;
};

/** Seven Apple-aligned text styles. Hierarchy comes from size and tone, not extra weights. */
export const typeScale: Record<TypeVariant, TypeStyle> = {
  display: { fontSize: 48, lineHeight: 52, fontWeight: "700", letterSpacing: -1 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: "700", letterSpacing: -0.4 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: "600", letterSpacing: -0.2 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  body: { fontSize: 16, lineHeight: 22, fontWeight: "400" },
  subhead: { fontSize: 14, lineHeight: 20, fontWeight: "400" },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
};

/** Restrained CSS `boxShadow` elevation levels (surfaces separate by tone, not heavy shadows). */
export const shadowLevels = {
  card: { offsetX: 0, offsetY: 1, blurRadius: 2, spreadDistance: 0, opacity: 0.04 },
  floating: { offsetX: 0, offsetY: 6, blurRadius: 16, spreadDistance: 0, opacity: 0.12 },
  overlay: { offsetX: 0, offsetY: 12, blurRadius: 28, spreadDistance: 0, opacity: 0.16 },
} as const;

export const shadows = {
  none: "none",
  /** Two layers: a crisp contact edge plus a wide, soft ambient lift. */
  card: "0 1px 2px rgba(20, 23, 21, 0.05), 0 6px 20px rgba(20, 23, 21, 0.06)",
  floating: `0 ${shadowLevels.floating.offsetY}px ${shadowLevels.floating.blurRadius}px rgba(0, 0, 0, ${shadowLevels.floating.opacity})`,
  overlay: `0 ${shadowLevels.overlay.offsetY}px ${shadowLevels.overlay.blurRadius}px rgba(0, 0, 0, ${shadowLevels.overlay.opacity})`,
} as const;

/** Spring configs for react-native-reanimated `withSpring`. */
export const spring = {
  /** Press feedback, toggles. */
  snappy: { damping: 20, stiffness: 300, mass: 1 },
  /** Layout changes, sheets, progress rings. */
  smooth: { damping: 26, stiffness: 180, mass: 1 },
} as const;

export const duration = {
  fast: 150,
  base: 250,
  slow: 400,
} as const;

/** Scale applied to pressables while pressed. */
export const pressScale = 0.97;

/** Opacity applied to pressables while pressed. */
export const pressOpacity = 0.88;

/**
 * Tag colors a user can pick for a workout routine. Stored with the routine, so
 * these are fixed hex values (muted natural tones, no purple/cyan).
 */
export const routineColors = [
  "#2E6F56", // sage
  "#4A76A8", // slate blue
  "#C47E1C", // warm ochre
  "#C85A4A", // terracotta
  "#6C8C4E", // olive
  "#8C6D4F", // warm umber
  "#B56B7A", // muted rose
] as const;

/** Unified central theme object. */
export const theme = {
  palettes,
  space,
  gutter,
  minTouch,
  radius,
  continuousCurve,
  typeScale,
  shadows,
  motion: {
    spring,
    duration,
    pressScale,
    pressOpacity,
  },
  routineColors,
} as const;

export type Theme = typeof theme;
