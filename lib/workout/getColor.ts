import baseGetColor, { type ColorName, type ColorScheme } from "@/lib/ui/getColor";

const aliases = {
  background: "background",
  foreground: "foreground",
  card: "base",
  cardForeground: "foreground",
  popover: "base",
  popoverForeground: "foreground",
  primary: "primary",
  primaryForeground: "onAccent",
  secondary: "secondary",
  secondaryForeground: "foreground",
  muted: "muted",
  mutedForeground: "mutedForeground",
  accent: "accent",
  accentForeground: "onAccent",
  destructive: "destructive",
  destructiveForeground: "onColor",
  success: "success",
  successForeground: "onColor",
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

export type WorkoutColorName = keyof typeof aliases | ColorName;

export default function getColor(
  name: WorkoutColorName,
  opacity?: number,
  scheme?: ColorScheme,
) {
  "worklet";
  const resolved: ColorName =
    name in aliases ? aliases[name as keyof typeof aliases] : (name as ColorName);
  return baseGetColor(resolved, opacity, scheme);
}
