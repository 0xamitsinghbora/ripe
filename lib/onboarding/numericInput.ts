import { clamp, parseLocaleFloat, round1 } from "@/shared/math";

export type ParsedNumber = {
  valid: boolean;
  value?: number;
  aboveMax: boolean;
};

/**
 * Parses typed onboarding numeric input (year, height, weight, waist).
 * Integers reject decimals/punctuation so "1998." never sneaks through as 1998.
 */
export function parseOnboardingNumber(
  raw: string,
  { min, max, allowDecimal = false }: { min: number; max: number; allowDecimal?: boolean },
): ParsedNumber {
  const trimmed = raw.trim();
  if (trimmed === "") return { valid: false, aboveMax: false };

  if (!allowDecimal) {
    if (!/^\d+$/.test(trimmed)) return { valid: false, aboveMax: false };
    const n = parseInt(trimmed, 10);
    if (!Number.isFinite(n)) return { valid: false, aboveMax: false };
    if (n >= min && n <= max) {
      return { valid: true, value: n, aboveMax: false };
    }
    return { valid: false, aboveMax: n > max };
  }

  // Allow at most one decimal separator (`.` or `,`) with optional digits.
  if (!/^\d*([.,]\d*)?$/.test(trimmed) || trimmed === "." || trimmed === ",") {
    return { valid: false, aboveMax: false };
  }
  const n = parseLocaleFloat(trimmed);
  if (!Number.isFinite(n)) return { valid: false, aboveMax: false };
  const rounded = round1(n);
  if (rounded >= min && rounded <= max) {
    return { valid: true, value: rounded, aboveMax: false };
  }
  return { valid: false, aboveMax: rounded > max };
}

/** Steps a numeric value by `delta` within `[min, max]`. */
export function stepOnboardingNumber(
  current: number,
  delta: number,
  { min, max, allowDecimal = false }: { min: number; max: number; allowDecimal?: boolean },
): number {
  const base = Number.isFinite(current) ? clamp(current, min, max) : min;
  const next = allowDecimal ? round1(base + delta) : Math.round(base + delta);
  return clamp(next, min, max);
}

/** Steps height in whole inches and returns normalized feet + inches. */
export function stepFeetInches(
  totalInches: number,
  delta: number,
  { minInches, maxInches }: { minInches: number; maxInches: number },
): { feet: number; inches: number; totalInches: number } {
  const next = clamp(Math.round(totalInches) + delta, minInches, maxInches);
  return {
    feet: Math.floor(next / 12),
    inches: next % 12,
    totalInches: next,
  };
}

/** Parses separate feet and inches strings into total inches within `[minInches, maxInches]`. */
export function parseFeetInches(
  ftRaw: string,
  inRaw: string,
  { minInches, maxInches }: { minInches: number; maxInches: number },
): { valid: boolean; totalInches?: number; aboveMax: boolean } {
  const ftTrim = ftRaw.trim();
  const inTrim = inRaw.trim();
  if (!/^\d+$/.test(ftTrim) || !/^\d+$/.test(inTrim)) {
    return { valid: false, aboveMax: false };
  }
  const feet = parseInt(ftTrim, 10);
  const inches = parseInt(inTrim, 10);
  if (inches > 11) {
    return { valid: false, aboveMax: feet * 12 + inches > maxInches };
  }
  const totalInches = feet * 12 + inches;
  if (totalInches >= minInches && totalInches <= maxInches) {
    return { valid: true, totalInches, aboveMax: false };
  }
  return { valid: false, aboveMax: totalInches > maxInches };
}
