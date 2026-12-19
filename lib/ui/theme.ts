import type { ViewStyle } from "react-native";

/**
 * Central design token theme for Ripe: the single source of truth for colour,
 * type, spacing and motion.
 *
 * Neutral base (off-white / near-black), ink for the main action, and six soft
 * colour families that each mean one thing: protein rose, carbs honey, fat
 * blue, water aqua, training lavender, fibre sage. Meal slots reuse them:
 * breakfast = carbs, lunch = fiber, snack = protein, dinner = train.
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
  /** Water (aqua). */
  info: RGB;
  /** Grey bars in charts (the highlighted bar is ink). */
  chartBar: RGB;
  /** Ring and progress-bar tracks. */
  track: RGB;
  /** A main button that's off. */
  disabledFill: RGB;
  /** A switch that's off. */
  switchOff: RGB;
  /** The selected segment of a `SegmentedControl`. */
  segment: RGB;
  /** Dashed goal and target lines on charts. */
  goalLine: RGB;
  /** The grab handle on sheets. */
  grabber: RGB;
  /** The dim layer behind sheets; use at 35%. */
  scrim: RGB;
  /** Scheme-independent white — camera overlays, media scrims. */
  white: RGB;
  /** Scheme-independent black — scrims, shadows. */
  black: RGB;
};

const light: SemanticColors = {
  bg: [246, 246, 243], // #F6F6F3 neutral canvas
  surface: [255, 255, 255], // #FFFFFF
  surfaceRaised: [255, 255, 255], // #FFFFFF
  fill: [238, 238, 234], // #EEEEEA
  border: [238, 238, 234], // #EEEEEA
  text: [23, 23, 27], // #17171B
  textSecondary: [95, 96, 104], // #5F6068
  textTertiary: [111, 112, 120], // #6F7078 (spec said #75767E, which is 4.17:1 on bg)
  accent: [23, 23, 27], // #17171B the main action is ink, not a colour
  accentSoft: [238, 238, 234], // #EEEEEA
  onAccent: [255, 255, 255], // #FFFFFF
  onColor: [255, 255, 255], // #FFFFFF
  diet: [104, 168, 106], // #68A86A = fiber data
  workout: [160, 134, 210], // #A086D2 = train data
  recovery: [94, 154, 216], // #5E9AD8 = fat data
  sleep: [47, 166, 192], // #2FA6C0 = water data
  protein: [212, 120, 128], // #D47880
  carbs: [191, 140, 62], // #BF8C3E
  fat: [94, 154, 216], // #5E9AD8
  success: [23, 23, 27], // #17171B success is ink, never green
  warning: [105, 69, 0], // #694500 carbs ink: "needs attention" text only
  danger: [118, 54, 61], // #76363D destructive actions only
  info: [47, 166, 192], // #2FA6C0 water
  chartBar: [214, 215, 220], // #D6D7DC
  track: [238, 238, 234], // #EEEEEA
  disabledFill: [220, 220, 216], // #DCDCD8
  switchOff: [220, 220, 216], // #DCDCD8
  segment: [255, 255, 255], // #FFFFFF
  goalLine: [196, 197, 203], // #C4C5CB
  grabber: [208, 208, 212], // #D0D0D4
  scrim: [20, 20, 28], // #14141C
  white: [255, 255, 255],
  black: [0, 0, 0],
};

const dark: SemanticColors = {
  bg: [17, 17, 19], // #111113 neutral canvas
  surface: [27, 27, 31], // #1B1B1F
  surfaceRaised: [35, 35, 40], // #232328
  fill: [38, 38, 43], // #26262B
  border: [38, 38, 43], // #26262B
  text: [242, 242, 244], // #F2F2F4
  textSecondary: [167, 168, 176], // #A7A8B0
  textTertiary: [140, 141, 149], // #8C8D95
  accent: [242, 242, 244], // #F2F2F4 the main action is ink, not a colour
  accentSoft: [38, 38, 43], // #26262B
  onAccent: [20, 20, 22], // #141416
  onColor: [255, 255, 255], // #FFFFFF
  diet: [140, 201, 141], // #8CC98D = fiber data
  workout: [188, 166, 236], // #BCA6EC = train data
  recovery: [136, 184, 236], // #88B8EC = fat data
  sleep: [98, 198, 220], // #62C6DC = water data
  protein: [238, 152, 160], // #EE98A0
  carbs: [227, 179, 106], // #E3B36A
  fat: [136, 184, 236], // #88B8EC
  success: [242, 242, 244], // #F2F2F4 success is ink, never green
  warning: [251, 226, 191], // #FBE2BF carbs ink: "needs attention" text only
  danger: [255, 211, 214], // #FFD3D6 destructive actions only
  info: [98, 198, 220], // #62C6DC water
  chartBar: [59, 60, 67], // #3B3C43
  track: [42, 42, 48], // #2A2A30
  disabledFill: [46, 46, 51], // #2E2E33
  switchOff: [58, 58, 64], // #3A3A40
  segment: [58, 58, 64], // #3A3A40
  goalLine: [90, 90, 98], // #5A5A62
  grabber: [74, 74, 80], // #4A4A50
  scrim: [0, 0, 0], // #000000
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

/** Pillar colours, from the families: diet = fiber, workout = train, recovery = fat, sleep = water (dark-scheme values). */
export const pillarColors: Record<PillarKey, PillarColorToken> = {
  diet: { accent: "#8CC98D", rgb: [140, 201, 141], soft: "#1E3020", onAccent: "#141416" },
  workout: { accent: "#BCA6EC", rgb: [188, 166, 236], soft: "#2B2540", onAccent: "#141416" },
  recovery: { accent: "#88B8EC", rgb: [136, 184, 236], soft: "#1C2A3A", onAccent: "#141416" },
  sleep: { accent: "#62C6DC", rgb: [98, 198, 220], soft: "#14303A", onAccent: "#141416" },
} as const;

export type FamilyKey = "protein" | "carbs" | "fat" | "water" | "train" | "fiber";
/** `tint`: card background; `data`: bars, dots, rings; `ink`: text and icons on the tint. */
export type Family = { tint: string; data: string; ink: string };

/** The soft colour families. Each means one thing; never use one for something else. */
export const families: Record<ColorScheme, Record<FamilyKey, Family>> = {
  light: {
    protein: { tint: "#FFE7E8", data: "#D47880", ink: "#76363D" },
    carbs: { tint: "#FBECD9", data: "#BF8C3E", ink: "#694500" },
    fat: { tint: "#E0F1FF", data: "#5E9AD8", ink: "#214F7C" },
    water: { tint: "#D9F4FB", data: "#2FA6C0", ink: "#00586B" },
    train: { tint: "#F1EAFF", data: "#A086D2", ink: "#554077" },
    fiber: { tint: "#E3F4E2", data: "#68A86A", ink: "#295A2C" },
  },
  dark: {
    protein: { tint: "#3A2427", data: "#EE98A0", ink: "#FFD3D6" },
    carbs: { tint: "#372B1B", data: "#E3B36A", ink: "#FBE2BF" },
    fat: { tint: "#1C2A3A", data: "#88B8EC", ink: "#CFE6FF" },
    water: { tint: "#14303A", data: "#62C6DC", ink: "#C6F0FA" },
    train: { tint: "#2B2540", data: "#BCA6EC", ink: "#E6DCFF" },
    fiber: { tint: "#1E3020", data: "#8CC98D", ink: "#D3F0D2" },
  },
};

/** A family's colours in a scheme. */
export function familyFor(scheme: ColorScheme, key: FamilyKey): Family {
  return families[scheme][key];
}

/** 4/8 spacing grid. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  "2xl": 24,
  "3xl": 32,
  "4xl": 48,
} as const;

/** Horizontal screen edge padding. */
export const gutter = space.xl;

/** Minimum touch target (dp). */
export const minTouch = 48;

/** Corner radius scale. Pair non-capsule radii with `continuousCurve`. */
export const radius = {
  xxs: 3, // micro bars, dividers
  xs: 6, // small badges, progress segments
  sm: 14, // icon tiles
  md: 20, // option cards, inputs
  lg: 26, // cards and main buttons
  xl: 30, // bottom sheets
  full: 9999, // pills, avatars
} as const;

/** Continuous squircle corners for non-capsule rounded surfaces on iOS. */
export const continuousCurve: Pick<ViewStyle, "borderCurve"> = {
  borderCurve: "continuous",
};

export type TypeVariant =
  | "hero"
  | "display"
  | "headlineXl"
  | "title1"
  | "question"
  | "title2"
  | "headline"
  | "body"
  | "callout"
  | "subhead"
  | "caption"
  | "overline";

type TypeStyle = {
  fontSize: number;
  lineHeight: number;
  fontWeight: "400" | "500" | "600" | "700" | "800";
  letterSpacing?: number;
};

/**
 * Plus Jakarta Sans throughout. Nothing is smaller than 11 (overline), and
 * only overline is under 12. Numbers that change use `numeric` on `Text`.
 */
export const typeScale: Record<TypeVariant, TypeStyle> = {
  /** One number filling a screen: the height or weight being set. */
  hero: { fontSize: 72, lineHeight: 76, fontWeight: "800", letterSpacing: -3 },
  /** The hero number (calories left). */
  display: { fontSize: 54, lineHeight: 56, fontWeight: "800", letterSpacing: -2 },
  /** The one sentence on the welcome screen. */
  headlineXl: { fontSize: 38, lineHeight: 44, fontWeight: "800", letterSpacing: -1 },
  /** Screen titles ("Good evening", "Food"). */
  title1: { fontSize: 30, lineHeight: 36, fontWeight: "800", letterSpacing: -0.6 },
  /** Onboarding and full-screen questions (`Title size="question"`). */
  question: { fontSize: 28, lineHeight: 34, fontWeight: "800", letterSpacing: -0.6 },
  /** Card titles. */
  title2: { fontSize: 22, lineHeight: 28, fontWeight: "800", letterSpacing: -0.4 },
  /** Section headings ("Eaten today"). */
  headline: { fontSize: 17, lineHeight: 22, fontWeight: "800" },
  /** Row titles; names use 600 or 700. */
  body: { fontSize: 16, lineHeight: 22, fontWeight: "500" },
  /** Text buttons and short action labels. */
  callout: { fontSize: 15, lineHeight: 20, fontWeight: "700" },
  /** Supporting text. */
  subhead: { fontSize: 14, lineHeight: 20, fontWeight: "500" },
  /** Meta lines ("Lunch · 1:30 PM"). */
  caption: { fontSize: 13, lineHeight: 18, fontWeight: "500" },
  /** Small-caps labels ("UP NEXT · DINNER"). Uppercased by `Text`. */
  overline: { fontSize: 11, lineHeight: 14, fontWeight: "800", letterSpacing: 1 },
};

/** Restrained CSS `boxShadow` elevation levels (surfaces separate by tone, not heavy shadows). */
export const shadowLevels = {
  card: { offsetX: 0, offsetY: 1, blurRadius: 2, spreadDistance: 0, opacity: 0.04 },
  floating: { offsetX: 0, offsetY: 6, blurRadius: 16, spreadDistance: 0, opacity: 0.12 },
  overlay: { offsetX: 0, offsetY: 12, blurRadius: 28, spreadDistance: 0, opacity: 0.16 },
} as const;

export const shadows = {
  /** Light cards: a soft contact shadow and a hairline edge. */
  card: "0 1px 2px rgba(20, 20, 30, 0.05), 0 0 0 1px rgba(20, 20, 30, 0.04)",
  /** Dark cards: no shadow, only an edge. */
  cardDark: "0 0 0 1px rgba(255, 255, 255, 0.06)",
  /** The selected segment of a `SegmentedControl`. */
  segment: "0 1px 3px rgba(0, 0, 0, 0.12)",
  /** Sheets rising from the bottom edge. */
  sheet: "0 -10px 40px rgba(0, 0, 0, 0.12)",
  /** The capture bar and other floating bars. */
  float: "0 10px 30px rgba(20, 20, 30, 0.10), 0 0 0 1px rgba(20, 20, 30, 0.05)",
  floatDark: "0 0 0 1px rgba(255, 255, 255, 0.09)",
} as const;

/** The card or float shadow for a scheme. */
export function shadowFor(kind: "card" | "float", scheme: ColorScheme): string {
  if (kind === "card") return scheme === "dark" ? shadows.cardDark : shadows.card;
  return scheme === "dark" ? shadows.floatDark : shadows.float;
}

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
 * Tag colours a user can pick for a workout routine: the six family data colours.
 * Stored with the routine, so these are fixed hex values.
 */
export const routineColors = [
  "#A086D2", // train lavender
  "#68A86A", // fibre sage
  "#5E9AD8", // fat blue
  "#BF8C3E", // carbs honey
  "#D47880", // protein rose
  "#2FA6C0", // water aqua
] as const;
