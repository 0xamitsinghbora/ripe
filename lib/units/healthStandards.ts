/**
 * Population-Specific Health & Physiological Guidelines Engine
 *
 * Implements medically recognized international guidelines:
 * 1. WHO Asian Population-Adjusted BMI Cutoffs (WHO Expert Consultation 2004 / ICMR)
 * 2. International Diabetes Federation (IDF) Regional Waist Circumference Thresholds
 * 3. Waist-to-Height Ratio (WHtR) Cardiovascular Risk Assessment
 * 4. Climate-Zone Hydration Multipliers (Tropical/Arid vs Temperate)
 */

import { t } from "@/lib/i18n/engine";

export type HealthCriteriaType = "asian" | "who_standard";

export type BmiCategory = "underweight" | "normal" | "overweight" | "obese";

export type BmiClassification = {
  bmi: number;
  category: BmiCategory;
  label: string; // e.g. "Normal Weight", "Overweight", "Obese Class I"
  criteria: HealthCriteriaType;
  criteriaName: string; // "WHO Asian Criteria" or "WHO Standard Criteria"
  badgeText: string; // "Normal (Asian Health Criteria)" or "Normal (WHO Standard)"
  healthyRange: { min: number; max: number };
  healthyRangeText: string; // "18.5 – 22.9" or "18.5 – 24.9"
  riskLevel: "low" | "standard" | "increased" | "high";
  colorToken: string; // theme color key or hex
  description: string;
};

/**
 * Asian Population Countries
 * Covered by the WHO Asian Expert Consultation and ICMR guidelines:
 * South Asia, East Asia, and Southeast Asia.
 */
export const ASIAN_HEALTH_STANDARD_COUNTRIES = new Set<string>([
  // South Asia
  "IN", // India
  "PK", // Pakistan
  "BD", // Bangladesh
  "LK", // Sri Lanka
  "NP", // Nepal
  "BT", // Bhutan
  "MV", // Maldives
  "AF", // Afghanistan
  // East Asia
  "CN", // China
  "JP", // Japan
  "KR", // South Korea
  "KP", // North Korea
  "TW", // Taiwan
  "HK", // Hong Kong
  "MO", // Macau
  "MN", // Mongolia
  // Southeast Asia
  "VN", // Vietnam
  "TH", // Thailand
  "ID", // Indonesia
  "PH", // Philippines
  "MY", // Malaysia
  "SG", // Singapore
  "MM", // Myanmar
  "KH", // Cambodia
  "LA", // Laos
  "BN", // Brunei
  "TL", // Timor-Leste
]);

/**
 * Checks whether a given country code should use the Asian health criteria.
 */
export function isAsianHealthStandard(countryCode?: string): boolean {
  if (!countryCode) return false;
  return ASIAN_HEALTH_STANDARD_COUNTRIES.has(countryCode.toUpperCase().trim());
}

/**
 * Calculate BMI from height (meters or centimeters) and weight (kg).
 */
export function calculateBmi(weightKg: number, heightMetersOrCm: number): number {
  if (weightKg <= 0 || heightMetersOrCm <= 0) return 0;
  const heightM = heightMetersOrCm > 3 ? heightMetersOrCm / 100 : heightMetersOrCm;
  const raw = weightKg / (heightM * heightM);
  return Math.round(raw * 10) / 10;
}

/**
 * Classify BMI according to WHO Standard vs WHO Asian Population-Adjusted Criteria.
 */
export function getBmiClassification(
  bmi: number,
  options?: {
    countryCode?: string;
    criteria?: "auto" | "asian" | "who_standard";
  }
): BmiClassification {
  const mode = options?.criteria ?? "auto";
  const useAsian =
    mode === "asian" ||
    (mode === "auto" && isAsianHealthStandard(options?.countryCode));

  const criteria: HealthCriteriaType = useAsian ? "asian" : "who_standard";
  const criteriaName = useAsian
    ? t("health.criteriaAsian")
    : t("health.criteriaWho");

  if (useAsian) {
    // --- WHO Asian Classification (Lancet 2004; ICMR 2009) ---
    // Underweight: < 18.5
    // Normal: 18.5 - 22.9
    // Overweight (Increased risk): 23.0 - 24.9
    // Obese (High risk): >= 25.0 (Class I: 25.0 - 29.9, Class II: >= 30.0)
    const healthyRange = { min: 18.5, max: 22.9 };
    const healthyRangeText = "18.5 – 22.9";

    if (bmi < 18.5) {
      return {
        bmi,
        category: "underweight",
        label: t("health.bmi.underweight"),
        criteria,
        criteriaName,
        badgeText: t("health.badge.underweight", { criteria: t("health.short.asian") }),
        healthyRange,
        healthyRangeText,
        riskLevel: "increased",
        colorToken: "yellow",
        description:
          t("health.desc.asianUnder"),
      };
    }

    if (bmi <= 22.9) {
      return {
        bmi,
        category: "normal",
        label: t("health.bmi.normal"),
        criteria,
        criteriaName,
        badgeText: t("health.badge.normal", { criteria: t("health.short.asian") }),
        healthyRange,
        healthyRangeText,
        riskLevel: "standard",
        colorToken: "green",
        description:
          t("health.desc.asianNormal"),
      };
    }

    if (bmi <= 24.9) {
      return {
        bmi,
        category: "overweight",
        label: t("health.bmi.overweightRisk"),
        criteria,
        criteriaName,
        badgeText: t("health.badge.overweight", { criteria: t("health.short.asian") }),
        healthyRange,
        healthyRangeText,
        riskLevel: "increased",
        colorToken: "amber",
        description:
          t("health.desc.asianOver"),
      };
    }

    return {
      bmi,
      category: "obese",
      label: t(bmi >= 30 ? "health.bmi.obese2" : "health.bmi.obese1"),
      criteria,
      criteriaName,
      badgeText: t("health.badge.obese", { criteria: t("health.short.asian") }),
      healthyRange,
      healthyRangeText,
      riskLevel: "high",
      colorToken: "destructive",
      description:
        t("health.desc.asianObese"),
    };
  }

  // --- Standard WHO Western/International Classification ---
  // Underweight: < 18.5
  // Normal: 18.5 - 24.9
  // Overweight: 25.0 - 29.9
  // Obese: >= 30.0
  const healthyRange = { min: 18.5, max: 24.9 };
  const healthyRangeText = "18.5 – 24.9";

  if (bmi < 18.5) {
    return {
      bmi,
      category: "underweight",
      label: t("health.bmi.underweight"),
      criteria,
      criteriaName,
      badgeText: t("health.badge.underweight", { criteria: t("health.short.who") }),
      healthyRange,
      healthyRangeText,
      riskLevel: "increased",
      colorToken: "yellow",
      description:
        t("health.desc.whoUnder"),
    };
  }

  if (bmi <= 24.9) {
    return {
      bmi,
      category: "normal",
      label: t("health.bmi.normal"),
      criteria,
      criteriaName,
      badgeText: t("health.badge.normal", { criteria: t("health.short.who") }),
      healthyRange,
      healthyRangeText,
      riskLevel: "standard",
      colorToken: "green",
      description:
        t("health.desc.whoNormal"),
    };
  }

  if (bmi <= 29.9) {
    return {
      bmi,
      category: "overweight",
      label: t("health.bmi.overweight"),
      criteria,
      criteriaName,
      badgeText: t("health.badge.overweight", { criteria: t("health.short.who") }),
      healthyRange,
      healthyRangeText,
      riskLevel: "increased",
      colorToken: "amber",
      description:
        t("health.desc.whoOver"),
    };
  }

  return {
    bmi,
    category: "obese",
    label: t(bmi >= 40 ? "health.bmi.obese3" : bmi >= 35 ? "health.bmi.obese2" : "health.bmi.obese1"),
    criteria,
    criteriaName,
    badgeText: t("health.badge.obese", { criteria: t("health.short.who") }),
    healthyRange,
    healthyRangeText,
    riskLevel: "high",
    colorToken: "destructive",
    description:
      t("health.desc.whoObese"),
  };
}

/**
 * 2. Waist Circumference Risk (International Diabetes Federation - IDF Guidelines)
 */
export type WaistRiskClassification = {
  waistCm: number;
  sex: "male" | "female";
  thresholdCm: number;
  substantialThresholdCm: number;
  status: "healthy" | "increased_risk" | "substantially_increased_risk";
  badgeText: string;
  criteriaName: string;
  colorToken: string;
  description: string;
};

export function evaluateWaistRisk(
  waistCm: number,
  sex: "male" | "female",
  countryCode?: string
): WaistRiskClassification {
  const isAsian = isAsianHealthStandard(countryCode);
  const criteriaName = isAsian
    ? t("health.idfAsian")
    : t("health.idfIntl");

  // IDF Regional Cutoffs:
  // Asian Men: > 90 cm increased risk; > 100 cm substantially increased
  // Europid Men: > 94 cm increased risk; > 102 cm substantially increased
  // All Women: > 80 cm increased risk; > 88 cm substantially increased
  const thresholdCm = sex === "female" ? 80 : isAsian ? 90 : 94;
  const substantialThresholdCm = sex === "female" ? 88 : isAsian ? 100 : 102;

  if (waistCm <= thresholdCm) {
    return {
      waistCm,
      sex,
      thresholdCm,
      substantialThresholdCm,
      status: "healthy",
      badgeText: t("health.waist.healthy"),
      criteriaName,
      colorToken: "green",
      description: t("health.waist.healthyDesc", { waist: waistCm, threshold: thresholdCm, criteria: criteriaName }),
    };
  }

  if (waistCm <= substantialThresholdCm) {
    return {
      waistCm,
      sex,
      thresholdCm,
      substantialThresholdCm,
      status: "increased_risk",
      badgeText: t("health.waist.increased", { threshold: thresholdCm }),
      criteriaName,
      colorToken: "amber",
      description: t("health.waist.increasedDesc", { waist: waistCm, threshold: thresholdCm }),
    };
  }

  return {
    waistCm,
    sex,
    thresholdCm,
    substantialThresholdCm,
    status: "substantially_increased_risk",
    badgeText: t("health.waist.high", { threshold: substantialThresholdCm }),
    criteriaName,
    colorToken: "destructive",
    description: t("health.waist.highDesc", { waist: waistCm, threshold: substantialThresholdCm }),
  };
}

/**
 * 3. Waist-to-Height Ratio (WHtR) Universal Health Indicator
 * "Keep waist circumference to less than half your height" (NICE UK / Ashwell)
 */
export type WaistToHeightClassification = {
  ratio: number;
  category: "underweight" | "healthy" | "increased_risk" | "high_risk";
  badgeText: string;
  colorToken: string;
  advice: string;
};

export function evaluateWaistToHeightRatio(
  waistCm: number,
  heightCm: number
): WaistToHeightClassification {
  if (heightCm <= 0 || waistCm <= 0) {
    return {
      ratio: 0,
      category: "healthy",
      badgeText: t("health.whtr.healthy"),
      colorToken: "green",
      advice: t("health.whtr.maintain"),
    };
  }

  const ratio = Math.round((waistCm / heightCm) * 100) / 100;

  if (ratio < 0.4) {
    return {
      ratio,
      category: "underweight",
      badgeText: t("health.whtr.under"),
      colorToken: "yellow",
      advice: t("health.whtr.underAdvice"),
    };
  }

  if (ratio <= 0.49) {
    return {
      ratio,
      category: "healthy",
      badgeText: t("health.whtr.healthy"),
      colorToken: "green",
      advice: t("health.whtr.healthyAdvice"),
    };
  }

  if (ratio <= 0.59) {
    return {
      ratio,
      category: "increased_risk",
      badgeText: t("health.whtr.increased"),
      colorToken: "amber",
      advice: t("health.whtr.increasedAdvice"),
    };
  }

  return {
    ratio,
    category: "high_risk",
    badgeText: t("health.whtr.high"),
    colorToken: "destructive",
    advice: t("health.whtr.highAdvice"),
  };
}

/**
 * 4. Climate-Zone Hydration Multiplier
 * Geographic regions with hot, arid, or tropical climate zones experience increased
 * trans-epidermal and respiratory water loss, requiring elevated baseline hydration.
 */
export const TROPICAL_ARID_CLIMATE_COUNTRIES = new Set<string>([
  // Middle East / GCC (Arid / Extreme Heat)
  "SA", "AE", "KW", "QA", "OM", "BH", "IQ", "EG", "JO", "YE",
  // South Asia (Tropical / Subtropical Monsoon)
  "IN", "PK", "BD", "LK", "NP",
  // Southeast Asia (Tropical Equatorial)
  "TH", "VN", "PH", "MY", "SG", "ID", "KH", "MM",
  // Tropical Africa
  "NG", "KE", "GH", "SN", "CI", "ET", "TZ", "UG", "SD",
  // Tropical Americas
  "BR", "MX", "CO", "VE", "PA", "CR", "CU", "DO", "JM",
]);

export function getClimateHydrationMultiplier(countryCode?: string): {
  multiplier: number;
  climateZone: "tropical_arid" | "temperate";
  label: string;
  percentageBonus: number;
} {
  if (!countryCode) {
    return {
      multiplier: 1.0,
      climateZone: "temperate",
      label: "Temperate Climate",
      percentageBonus: 0,
    };
  }

  const isTropicalArid = TROPICAL_ARID_CLIMATE_COUNTRIES.has(
    countryCode.toUpperCase().trim()
  );

  if (isTropicalArid) {
    return {
      multiplier: 1.15, // +15% baseline fluid requirement
      climateZone: "tropical_arid",
      label: "Tropical / Arid Climate (+15%)",
      percentageBonus: 15,
    };
  }

  return {
    multiplier: 1.0,
    climateZone: "temperate",
    label: "Temperate Climate",
    percentageBonus: 0,
  };
}
