import { palettes, type ColorName, type ColorScheme } from "./theme";

export type { ColorName, ColorScheme };

export default function getColor(
  name: ColorName,
  opacity?: number,
  scheme: ColorScheme = "dark",
) {
  "worklet";
  const color = palettes[scheme][name];

  if (opacity !== undefined) {
    return `rgba(${color.join(", ")}, ${opacity})`;
  }

  return `rgb(${color.join(", ")})`;
}
