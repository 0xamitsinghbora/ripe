/** WCAG 2 contrast between two colours, from "#RRGGBB" or an RGB tuple. */
type Colour = string | readonly [number, number, number];

function channels(colour: Colour): readonly [number, number, number] {
  if (typeof colour !== "string") return colour;
  const hex = colour.replace("#", "");
  const at = (i: number) => parseInt(hex.slice(i, i + 2), 16);
  return [at(0), at(2), at(4)];
}

function luminance(colour: Colour): number {
  const [r, g, b] = channels(colour).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** From 1 (same) to 21 (black on white). */
export function contrastRatio(a: Colour, b: Colour): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
