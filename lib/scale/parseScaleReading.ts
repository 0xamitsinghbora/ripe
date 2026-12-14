import {
  MAX_DECIMALS,
  MAX_PLAUSIBLE,
  toGrams,
  type ScaleUnit,
} from "./units";

/**
 * Parses the numeric reading off a kitchen-scale display from raw OCR text.
 *
 * Seven-segment digits break the character-separability assumption that general
 * OCR recognizers are trained on, so a handful of glyph confusions are routine.
 * We normalize the known ones, then reject anything implausible for a kitchen
 * scale rather than surfacing a confident wrong number.
 */

export type ScaleReading = {
  /** Value exactly as shown on the display, in `unit`. */
  value: number;
  /** Unit the value is expressed in. */
  unit: ScaleUnit;
  /** `value` converted to grams. */
  grams: number;
  /** Whether a unit token was recognized on the display itself. */
  unitFromDisplay: boolean;
  /** Normalized text the value was parsed from, kept for debugging. */
  raw: string;
};

/**
 * Glyph confusions specific to seven-segment and LCD displays. Applied only to
 * tokens that already look numeric, so we never mangle real words.
 */
const GLYPH_FIXES: Record<string, string> = {
  o: "0",
  O: "0",
  D: "0",
  Q: "0",
  l: "1",
  I: "1",
  i: "1",
  "|": "1",
  "]": "1",
  Z: "2",
  z: "2",
  S: "5",
  s: "5",
  b: "6",
  G: "6",
  T: "7",
  B: "8",
  g: "9",
  q: "9",
};

/** Unit tokens, longest-first so "kg" wins over "g" and "fl oz" over "oz". */
const UNIT_TOKENS: [RegExp, ScaleUnit][] = [
  [/fl\s*\.?\s*oz/i, "floz"],
  [/\bkg\b|\bkgs\b/i, "kg"],
  [/\blbs?\b/i, "lb"],
  [/\bml\b/i, "ml"],
  [/\boz\b/i, "oz"],
  [/\bg\b|\bgr\b|\bgram?s?\b/i, "g"],
];

function detectUnit(text: string): ScaleUnit | null {
  for (const [pattern, unit] of UNIT_TOKENS) {
    if (pattern.test(text)) return unit;
  }
  return null;
}

const GLYPH_PATTERN = new RegExp(
  `[${Object.keys(GLYPH_FIXES)
    .map((char) => char.replace(/[\]\\^-]/g, "\\$&"))
    .join("")}]`,
  "g"
);

/** Replaces known seven-segment glyph confusions with their digit. */
function fixGlyphs(token: string): string {
  return token.replace(GLYPH_PATTERN, (char) => GLYPH_FIXES[char] ?? char);
}

/**
 * Extracts the most likely numeric token from OCR text.
 *
 * Displays sometimes emit stray marks (unit glyphs, tare/stable indicators), so
 * we prefer the longest digit run — the weight is almost always the largest
 * glyph group on the display.
 */
function extractNumericToken(text: string): string | null {
  // Unify decimal separators; some displays and recognizers emit a comma.
  const unified = text.replace(/,/g, ".");

  const candidates = unified
    .split(/\s+/)
    .map((token) => fixGlyphs(token))
    // Keep leading sign, digits and a single decimal point.
    .map((token) => token.replace(/[^0-9.-]/g, ""))
    .filter((token) => /\d/.test(token));

  if (candidates.length === 0) return null;

  return candidates.reduce((best, token) =>
    countDigits(token) > countDigits(best) ? token : best
  );
}

function countDigits(token: string): number {
  return (token.match(/\d/g) ?? []).length;
}

/**
 * Parses OCR text into a validated scale reading.
 *
 * @param text Concatenated OCR output for the display region.
 * @param fallbackUnit Unit configured by the user, used when the display's own
 *   unit glyph is absent or unreadable. Unit glyphs are small and inconsistent
 *   across scales, so the configured value is the reliable source.
 * @returns The reading, or `null` when nothing plausible was found.
 */
export default function parseScaleReading(
  text: string,
  fallbackUnit: ScaleUnit
): ScaleReading | null {
  const token = extractNumericToken(text);
  if (!token) return null;

  // Reject multiple decimal points or misplaced signs outright.
  if (!/^-?\d*\.?\d+$/.test(token)) return null;

  const value = Number.parseFloat(token);
  if (!Number.isFinite(value)) return null;

  const detectedUnit = detectUnit(text);
  const unit = detectedUnit ?? fallbackUnit;

  // Negative readings mean the scale is tared and the item was removed.
  if (value < 0) return null;

  if (value > MAX_PLAUSIBLE[unit]) return null;

  const decimals = token.split(".")[1]?.length ?? 0;
  if (decimals > MAX_DECIMALS[unit]) return null;

  return {
    value,
    unit,
    grams: toGrams(value, unit),
    unitFromDisplay: detectedUnit !== null,
    raw: token,
  };
}
