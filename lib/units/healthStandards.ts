/**
 * Population-Specific Health & Physiological Guidelines Engine
 *
 * Implements medically recognized international guidelines:
 * 1. WHO Asian Population-Adjusted BMI Cutoffs (WHO Expert Consultation 2004 / ICMR)
 * 2. International Diabetes Federation (IDF) Regional Waist Circumference Thresholds
 * 3. Waist-to-Height Ratio (WHtR) Cardiovascular Risk Assessment
 * 4. Climate-Zone Hydration Multipliers (Tropical/Arid vs Temperate)
 */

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
    ? "WHO Asian Criteria (WHO / ICMR)"
    : "WHO International Standard";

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
        label: "Underweight",
        criteria,
        criteriaName,
        badgeText: "Underweight (Asian Health Criteria)",
        healthyRange,
        healthyRangeText,
        riskLevel: "increased",
        colorToken: "yellow",
        description:
          "Below recommended BMI threshold for Asian populations. May indicate nutritional or lean mass deficiency.",
      };
    }

    if (bmi <= 22.9) {
      return {
        bmi,
        category: "normal",
        label: "Normal Weight",
        criteria,
        criteriaName,
        badgeText: "Normal (Asian Health Criteria)",
        healthyRange,
        healthyRangeText,
        riskLevel: "standard",
        colorToken: "green",
        description:
          "Optimal BMI within the WHO Asian healthy reference range (18.5–22.9). Associated with lowest metabolic and cardiovascular risk.",
      };
    }

    if (bmi <= 24.9) {
      return {
        bmi,
        category: "overweight",
        label: "Overweight (Increased Risk)",
        criteria,
        criteriaName,
        badgeText: "Overweight (Asian Health Criteria)",
        healthyRange,
        healthyRangeText,
        riskLevel: "increased",
        colorToken: "amber",
        description:
          "In Asian populations, cardiovascular and type 2 diabetes risk increases at BMI ≥ 23.0 due to higher central fat accumulation at lower body weights.",
      };
    }

    return {
      bmi,
      category: "obese",
      label: bmi >= 30 ? "Obese Class II" : "Obese Class I",
      criteria,
      criteriaName,
      badgeText: "Obese (Asian Health Criteria)",
      healthyRange,
      healthyRangeText,
      riskLevel: "high",
      colorToken: "destructive",
      description:
        "Above the Asian obesity threshold (≥ 25.0). Strongly correlated with elevated insulin resistance and visceral adiposity.",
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
      label: "Underweight",
      criteria,
      criteriaName,
      badgeText: "Underweight (WHO Standard)",
      healthyRange,
      healthyRangeText,
      riskLevel: "increased",
      colorToken: "yellow",
      description:
        "Below international reference minimum. May require progressive caloric surplus to build lean structural tissue.",
    };
  }

  if (bmi <= 24.9) {
    return {
      bmi,
      category: "normal",
      label: "Normal Weight",
      criteria,
      criteriaName,
      badgeText: "Normal (WHO Standard)",
      healthyRange,
      healthyRangeText,
      riskLevel: "standard",
      colorToken: "green",
      description:
        "Within international reference range (18.5–24.9). Correlated with balanced cardiovascular health.",
    };
  }

  if (bmi <= 29.9) {
    return {
      bmi,
      category: "overweight",
      label: "Overweight",
      criteria,
      criteriaName,
      badgeText: "Overweight (WHO Standard)",
      healthyRange,
      healthyRangeText,
      riskLevel: "increased",
      colorToken: "amber",
      description:
        "Above international normal range (25.0–29.9). Consider dietary composition or resistance training to optimize body composition.",
    };
  }

  return {
    bmi,
    category: "obese",
    label: bmi >= 40 ? "Obese Class III" : bmi >= 35 ? "Obese Class II" : "Obese Class I",
    criteria,
    criteriaName,
    badgeText: "Obese (WHO Standard)",
    healthyRange,
    healthyRangeText,
    riskLevel: "high",
    colorToken: "destructive",
    description:
      "Above international obesity threshold (≥ 30.0). Associated with elevated cardiovascular and metabolic strain.",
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
    ? "IDF Asian Regional Guideline"
    : "IDF Europid / International Guideline";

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
      badgeText: "Healthy Waist Circumference",
      criteriaName,
      colorToken: "green",
      description: `Waist circumference (${waistCm} cm) is below the ${thresholdCm} cm metabolic risk threshold for ${criteriaName}.`,
    };
  }

  if (waistCm <= substantialThresholdCm) {
    return {
      waistCm,
      sex,
      thresholdCm,
      substantialThresholdCm,
      status: "increased_risk",
      badgeText: `Increased Risk (> ${thresholdCm} cm)`,
      criteriaName,
      colorToken: "amber",
      description: `Waist circumference (${waistCm} cm) exceeds the ${thresholdCm} cm threshold, indicating elevated visceral adiposity and insulin resistance risk.`,
    };
  }

  return {
    waistCm,
    sex,
    thresholdCm,
    substantialThresholdCm,
    status: "substantially_increased_risk",
    badgeText: `High Risk (> ${substantialThresholdCm} cm)`,
    criteriaName,
    colorToken: "destructive",
    description: `Waist circumference (${waistCm} cm) exceeds ${substantialThresholdCm} cm, indicating substantially elevated cardiovascular risk.`,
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
      badgeText: "Healthy Shape",
      colorToken: "green",
      advice: "Maintain regular physical activity.",
    };
  }

  const ratio = Math.round((waistCm / heightCm) * 100) / 100;

  if (ratio < 0.4) {
    return {
      ratio,
      category: "underweight",
      badgeText: "Underweight Central Mass",
      colorToken: "yellow",
      advice: "Take care: ratio < 0.40 may indicate insufficient core mass.",
    };
  }

  if (ratio <= 0.49) {
    return {
      ratio,
      category: "healthy",
      badgeText: "Healthy Shape",
      colorToken: "green",
      advice: "Ideal: waist circumference is less than half your height (ratio < 0.50).",
    };
  }

  if (ratio <= 0.59) {
    return {
      ratio,
      category: "increased_risk",
      badgeText: "Increased Central Fat Risk",
      colorToken: "amber",
      advice: "Consider action: waist exceeds half your height. Focus on visceral fat reduction.",
    };
  }

  return {
    ratio,
    category: "high_risk",
    badgeText: "Substantially Elevated Risk",
    colorToken: "destructive",
    advice: "Take action: ratio ≥ 0.60 is strongly linked to elevated cardiovascular risks.",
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
