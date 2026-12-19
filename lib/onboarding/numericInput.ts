import { parseLocaleFloat, round1 } from "@/shared/math";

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
