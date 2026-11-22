import baseGetColor, { type ColorScheme } from "@/lib/ui/getColor";

const aliases = {
  background: "background",
  foreground: "foreground",
  card: "base",
  cardForeground: "foreground",
  popover: "base",
  popoverForeground: "foreground",
  primary: "primary",
  primaryForeground: "base",
  secondary: "secondary",
  secondaryForeground: "foreground",
  muted: "muted",
  mutedForeground: "mutedForeground",
  accent: "muted",
  accentForeground: "foreground",
  destructive: "destructive",
  destructiveForeground: "base",
  success: "green",
  successForeground: "base",
  link: "primary",
  border: "secondary",
  input: "secondary",
  ring: "primary",

  red: "red",
  orange: "orange",
  amber: "amber",
  yellow: "yellow",
  lime: "lime",
  green: "green",
  emerald: "emerald",
  teal: "teal",
  cyan: "cyan",
  sky: "sky",
  blue: "blue",
  indigo: "indigo",
  violet: "violet",
  purple: "purple",
  fuchsia: "fuchsia",
  pink: "pink",
  rose: "rose",
} as const;

export type WorkoutColorName = keyof typeof aliases;

export default function getColor(
  name: WorkoutColorName,
  opacity?: number,
  scheme?: ColorScheme,
) {
  "worklet";
  return baseGetColor(aliases[name], opacity, scheme);
}
