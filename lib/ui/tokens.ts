/**
 * Design tokens — the single source of truth for spacing, radius, type and
 * motion. Colors live in `getColor.ts` (they need light/dark variants).
 *
 * Feature code must use these instead of raw numbers. See todo/UI-PLAN.md §3.
 */

/** 4pt spacing scale. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  "2xl": 32,
  "3xl": 48,
} as const;

/** Horizontal screen padding. */
export const gutter = space.lg;

/** Only four radii exist. */
export const radius = {
  sm: 8, // chips, inputs
  md: 14, // rows, small surfaces
  lg: 22, // sections, sheets, hero cards
  full: 999, // pills, avatars, FAB
} as const;

export type TypeVariant =
  | "display"
  | "title1"
  | "title2"
  | "headline"
  | "body"
  | "subhead"
  | "caption";

type TypeStyle = {
  fontSize: number;
  lineHeight: number;
  fontWeight: "400" | "500" | "600" | "700";
  letterSpacing?: number;
};

/** Seven text styles. Hierarchy comes from size and color, not weight. */
export const typeScale: Record<TypeVariant, TypeStyle> = {
  display: { fontSize: 48, lineHeight: 52, fontWeight: "700", letterSpacing: -1 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: "700", letterSpacing: -0.4 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: "600", letterSpacing: -0.2 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  body: { fontSize: 16, lineHeight: 22, fontWeight: "400" },
  subhead: { fontSize: 14, lineHeight: 20, fontWeight: "400" },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
};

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
} as const;

/** Scale applied to pressables while pressed. */
export const pressScale = 0.97;

/** Minimum touch target (dp). */
export const minTouch = 48;

/**
 * Tag colors a user can pick for a routine. Stored with the routine, so these
 * are fixed hex values (not theme tokens). Muted to sit inside the palette.
 */
export const routineColors = [
  "#4A86E0",
  "#2F9D6A",
  "#7C6BD6",
  "#D48A1E",
  "#D6453B",
  "#2A9DB0",
  "#D8628F",
] as const;
