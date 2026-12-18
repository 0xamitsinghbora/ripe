import type { ViewStyle } from "react-native";

/**
 * Central design token theme for Ripe — the single source of truth extending
 * our React Native `StyleSheet` styling system.
 *
 * Palette: HealthOS dark-first system — Night (`#1B1B1D`) deep dark canvas
 * and Graphite (`#2A2A2D`) high-contrast card surfaces, with four vibrant
 * pillar accents (Diet Orange `#FF8A2B`, Workout Pink `#F58AC0`, Recovery
 * Lilac `#C3A8FF`, Sleep Blue `#3B79F2`). Light mode remains available for
 * users who explicitly choose it in settings.
 */

type RGB = readonly [number, number, number];

type SemanticColors = {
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
  /** Pillar accent colors (Diet, Workout, Recovery, Sleep). */
  diet: RGB;
  workout: RGB;
  recovery: RGB;
  sleep: RGB;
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
  bg: [247, 245, 240], // #F7F5F0 warm paper
  surface: [255, 255, 255], // #FFFFFF
  surfaceRaised: [255, 255, 255], // #FFFFFF
  fill: [239, 236, 229], // #EFECE5
  border: [229, 225, 216], // #E5E1D8
  text: [23, 20, 15], // #17140F warm ink
  textSecondary: [107, 101, 92], // #6B655C
  textTertiary: [158, 151, 140], // #9E978C
  accent: [207, 74, 28], // #CF4A1C persimmon (4.5:1 on white)
  accentSoft: [251, 236, 228], // #FBECE4
  onAccent: [255, 255, 255], // #FFFFFF
  onColor: [255, 255, 255], // #FFFFFF
  diet: [207, 74, 28], // #CF4A1C orange
  workout: [209, 59, 134], // #D13B86 pink
  recovery: [118, 74, 224], // #764AE0 lilac
  sleep: [37, 93, 214], // #255DD6 blue
  protein: [208, 47, 92], // #D02F5C raspberry
  carbs: [208, 140, 11], // #D08C0B saffron
  fat: [46, 111, 219], // #2E6FDB cobalt
  success: [30, 138, 87], // #1E8A57
  warning: [199, 122, 10], // #C77A0A
  danger: [209, 47, 47], // #D12F2F
  info: [31, 147, 184], // #1F93B8 sea (water)
  white: [255, 255, 255],
  black: [0, 0, 0],
};

const dark: SemanticColors = {
  bg: [27, 27, 29], // #1B1B1D Night deep dark canvas
  surface: [42, 42, 45], // #2A2A2D Graphite high-contrast card surface
  surfaceRaised: [54, 54, 58], // #36363A elevated Graphite surface
  fill: [58, 58, 62], // #3A3A3E tracks, chips, inputs
  border: [72, 72, 78], // #48484E crisp hairline
  text: [246, 246, 248], // #F6F6F8 primary foreground
  textSecondary: [168, 168, 176], // #A8A8B0
  textTertiary: [154, 154, 162], // #9A9AA2 (5.1:1 on surface)
  accent: [255, 138, 43], // #FF8A2B Orange primary accent
  accentSoft: [58, 37, 20], // #3A2514
  onAccent: [27, 27, 29], // #1B1B1D Night ink on Orange
  onColor: [255, 255, 255], // #FFFFFF
  diet: [255, 138, 43], // #FF8A2B Orange (Diet)
  workout: [245, 138, 192], // #F58AC0 Pink (Workout)
  recovery: [195, 168, 255], // #C3A8FF Lilac (Recovery)
  sleep: [59, 121, 242], // #3B79F2 Blue (Sleep)
  protein: [245, 138, 192], // #F58AC0 Pink
  carbs: [255, 138, 43], // #FF8A2B Orange
  fat: [110, 155, 255], // #6E9BFF Blue (5.3:1 on surface as text; Sleep stays #3B79F2)
  success: [74, 201, 138], // #4AC98A
  warning: [240, 170, 60], // #F0AA3C
  danger: [255, 102, 92], // #FF665C
  info: [92, 195, 227], // #5CC3E3
  white: [255, 255, 255],
  black: [0, 0, 0],
};

export const palettes = { light, dark } as const;

export type ColorScheme = "light" | "dark";
export type ColorName = keyof SemanticColors;

export type PillarKey = "diet" | "workout" | "recovery" | "sleep";

type PillarColorToken = {
  /** Vibrant pillar accent hex (HealthOS palette). */
  accent: string;
  /** RGB tuple for worklet or opacity helpers. */
  rgb: RGB;
  /** Soft tinted surface for badges and secondary pillar cards on dark canvas. */
  soft: string;
  /** High-contrast foreground rendered on top of the vibrant pillar accent. */
  onAccent: string;
};

/** Vibrant pillar accent colors (Diet, Workout, Recovery, Sleep). */
export const pillarColors: Record<PillarKey, PillarColorToken> = {
  diet: {
    accent: "#FF8A2B",
    rgb: [255, 138, 43],
    soft: "#3A2514",
    onAccent: "#1B1B1D",
  },
  workout: {
    accent: "#F58AC0",
    rgb: [245, 138, 192],
    soft: "#38212E",
    onAccent: "#1B1B1D",
  },
  recovery: {
    accent: "#C3A8FF",
    rgb: [195, 168, 255],
    soft: "#2D273D",
    onAccent: "#1B1B1D",
  },
  sleep: {
    accent: "#3B79F2",
    rgb: [59, 121, 242],
    soft: "#1C2942",
    onAccent: "#FFFFFF",
  },
} as const;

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

/** Strict corner radius scale aligned with HealthOS (3, 5, 7, 18, 20, 22). Pair non-capsule radii with `continuousCurve`. */
export const radius = {
  xxs: 3, // micro bars, dividers
  xs: 5, // small badges, progress segments
  sm: 7, // chips, inputs, icon tiles
  md: 18, // rows, buttons, compact controls
  lg: 20, // grouped sections, cards
  xl: 22, // dialogs and bottom sheets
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
  | "caption"
  | "overline";

type TypeStyle = {
  fontSize: number;
  lineHeight: number;
  fontWeight: "400" | "500" | "600" | "700";
  letterSpacing?: number;
};

/** Editorial serif display paired with clean sans-serif body text styles. */
export const typeScale: Record<TypeVariant, TypeStyle> = {
  display: { fontSize: 56, lineHeight: 60, fontWeight: "400", letterSpacing: -0.8 },
  title1: { fontSize: 30, lineHeight: 36, fontWeight: "400", letterSpacing: -0.4 },
  title2: { fontSize: 20, lineHeight: 26, fontWeight: "600", letterSpacing: -0.3 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  body: { fontSize: 16, lineHeight: 22, fontWeight: "400" },
  subhead: { fontSize: 14, lineHeight: 20, fontWeight: "400" },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
  /** Small-caps section label: the editorial "nutrition label" voice. Uppercase the string. */
  overline: { fontSize: 11, lineHeight: 14, fontWeight: "600", letterSpacing: 1.1 },
};

/** Restrained CSS `boxShadow` elevation levels (surfaces separate by tone, not heavy shadows). */
export const shadowLevels = {
  card: { offsetX: 0, offsetY: 1, blurRadius: 2, spreadDistance: 0, opacity: 0.04 },
  floating: { offsetX: 0, offsetY: 6, blurRadius: 16, spreadDistance: 0, opacity: 0.12 },
  overlay: { offsetX: 0, offsetY: 12, blurRadius: 28, spreadDistance: 0, opacity: 0.16 },
} as const;

export const shadows = {
  /** A crisp 1px ink ring plus a contact shadow: the edge is drawn, not blurred. */
  card: "0 0 0 1px rgba(23, 20, 15, 0.045), 0 2px 6px rgba(23, 20, 15, 0.04)",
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

/**
 * Cubic-bezier control points. The built-in curves are too weak to feel
 * intentional. `out` for anything entering or responding (starts fast, so it
 * feels instant); `inOut` for things moving on screen; `drawer` for sheets.
 * Never ease-in for UI: it delays the moment the user is watching.
 */
export const curves = {
  out: [0.23, 1, 0.32, 1],
  inOut: [0.77, 0, 0.175, 1],
  drawer: [0.32, 0.72, 0, 1],
} as const;

/** Scale applied to pressables while pressed. */
export const pressScale = 0.97;

/** Opacity applied to pressables while pressed. */
export const pressOpacity = 0.92;

/**
 * Tag colors a user can pick for a workout routine. Stored with the routine, so
 * these are fixed hex values (muted natural tones, no purple/cyan).
 */
export const routineColors = [
  "#CF4A1C", // persimmon
  "#2E6F56", // sage
  "#4A76A8", // slate blue
  "#C47E1C", // warm ochre
  "#C85A4A", // terracotta
  "#6C8C4E", // olive
  "#8C6D4F", // warm umber
  "#B56B7A", // muted rose
] as const;
