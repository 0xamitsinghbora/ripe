import { getLookForFat } from "@/lib/body/assessBody";
import { ProfileData } from "@/lib/db/types";
import { SelectOption } from "@/components/ui/Select";
import { getBmiClassification } from "../units/healthStandards";
import {
  FlameIcon,
  ShieldIcon,
  DumbbellIcon,
  FeatherIcon,
  ZapIcon,
  HeartIcon,
} from "lucide-react-native";
import { lookup } from "@/lib/workout/utils/safeAccess";
import { t } from "@/lib/i18n/engine";
export type BodyGoal = NonNullable<ProfileData["bodyGoal"]>;

export type BodyProportions = {
  shoulders: number;
  waist: number;
  hips: number;
};

export type PhysiqueArchetypeKey =
  | "ultra_lean"
  | "lean"
  | "fit"
  | "average"
  | "obese"
  | "severely_obese";

export type PhysiqueArchetypeDetails = {
  key: PhysiqueArchetypeKey;
  label: string;
  bfRangeMale: string;
  bfRangeFemale: string;
  targetBfMale: { min: number; max: number };
  targetBfFemale: { min: number; max: number };
  appearance: string;
  pros: string[];
  cons: string[];
};

export const PHYSIQUE_ARCHETYPES: Record<PhysiqueArchetypeKey, PhysiqueArchetypeDetails> = {
  ultra_lean: {
    key: "ultra_lean",
    label: "Ultra Lean",
    bfRangeMale: "< 10%",
    bfRangeFemale: "< 20%",
    targetBfMale: { min: 6, max: 9 },
    targetBfFemale: { min: 15, max: 19 },
    appearance: "Deep ab & muscle separation, minimal fat",
    pros: ["Sharp definition and vascularity", "Maximum visible muscle detail"],
    cons: ["Strict dieting required", "Harder to sustain energy and hormones long-term"],
  },
  lean: {
    key: "lean",
    label: "Lean",
    bfRangeMale: "10–15%",
    bfRangeFemale: "20–22%",
    targetBfMale: { min: 10, max: 15 },
    targetBfFemale: { min: 20, max: 22 },
    appearance: "Visible abs, cut and defined",
    pros: ["Good to great aesthetics"],
    cons: ["Requires planning, consistency, skillful eating"],
  },
  fit: {
    key: "fit",
    label: "Fit",
    bfRangeMale: "15–20%",
    bfRangeFemale: "22–26%",
    targetBfMale: { min: 15, max: 20 },
    targetBfFemale: { min: 22, max: 26 },
    appearance: "Slightly visible abs or no abs, muscular fullness",
    pros: [
      "Easy maintenance",
      "Looks bigger in clothes",
      "Absolute strength when combined with high muscle mass",
    ],
    cons: [
      "Less visual impact naked",
      "Requires significant muscle mass to look impressive",
    ],
  },
  average: {
    key: "average",
    label: "Average",
    bfRangeMale: "20–25%",
    bfRangeFemale: "26–31%",
    targetBfMale: { min: 20, max: 25 },
    targetBfFemale: { min: 26, max: 31 },
    appearance: "Fat when naked, soft midsection",
    pros: ["Average lifestyle, relaxed eating"],
    cons: ["Unhealthy, second class quality of life"],
  },
  obese: {
    key: "obese",
    label: "Obese",
    bfRangeMale: "25–35%",
    bfRangeFemale: "32–40%",
    targetBfMale: { min: 25, max: 35 },
    targetBfFemale: { min: 32, max: 40 },
    appearance: "Excess body fat, rounded silhouette",
    pros: ["No restrictions"],
    cons: [
      "Lifestyle diseases",
      "Psychological problems",
      "Poor fitness",
      "Reduced life span",
    ],
  },
  severely_obese: {
    key: "severely_obese",
    label: "Severely Obese",
    bfRangeMale: "35+%",
    bfRangeFemale: "40+%",
    targetBfMale: { min: 35, max: 45 },
    targetBfFemale: { min: 40, max: 50 },
    appearance: "Heavy generalized and abdominal fat",
    pros: ["No restrictions"],
    cons: [
      "High risk of metabolic & cardiovascular disease",
      "Joint strain and mobility limits",
      "Reduced life span",
    ],
  },
};

type BodyGoalConfig = SelectOption & {
  sex?: ProfileData["sex"];
  targetBfRange: { min: number; max: number };
  defaultWeeklyRateKg: number;
  proportions: BodyProportions;
};

const bodyGoalConfigs: Record<BodyGoal, BodyGoalConfig> = {
  ultra_lean: {
    name: "ultra_lean",
    label: "Ultra Lean",
    description: "Deep definition, minimal body fat",
    Icon: FlameIcon,
    targetBfRange: { min: 6, max: 9 },
    defaultWeeklyRateKg: 0.5,
    proportions: { shoulders: 0.85, waist: 0.32, hips: 0.43 },
  },
  lean: {
    name: "lean",
    label: "Lean",
    description: "Visible abs, good to great aesthetics",
    Icon: FlameIcon,
    targetBfRange: { min: 10, max: 15 },
    defaultWeeklyRateKg: 0.5,
    proportions: { shoulders: 0.85, waist: 0.35, hips: 0.45 },
  },
  fit: {
    name: "fit",
    label: "Fit",
    description: "Looks bigger in clothes, high absolute strength",
    Icon: ZapIcon,
    targetBfRange: { min: 15, max: 20 },
    defaultWeeklyRateKg: 0.35,
    proportions: { shoulders: 0.95, waist: 0.42, hips: 0.52 },
  },
  average: {
    name: "average",
    label: "Average",
    description: "Average lifestyle, relaxed nutrition",
    Icon: HeartIcon,
    targetBfRange: { min: 20, max: 25 },
    defaultWeeklyRateKg: 0.25,
    proportions: { shoulders: 0.75, waist: 0.55, hips: 0.55 },
  },
  obese: {
    name: "obese",
    label: "Obese",
    description: "No restrictions, high body fat",
    Icon: ShieldIcon,
    targetBfRange: { min: 25, max: 35 },
    defaultWeeklyRateKg: 0.5,
    proportions: { shoulders: 0.7, waist: 0.75, hips: 0.65 },
  },
  severely_obese: {
    name: "severely_obese",
    label: "Severely Obese",
    description: "Very high body fat",
    Icon: ShieldIcon,
    targetBfRange: { min: 35, max: 45 },
    defaultWeeklyRateKg: 0.5,
    proportions: { shoulders: 0.72, waist: 0.85, hips: 0.75 },
  },
  // Legacy mappings for backwards-compatibility
  athletic: {
    name: "athletic",
    label: "Athletic (Fit)",
    description: "Strong V-shape, balanced muscle",
    Icon: ShieldIcon,
    sex: "male",
    targetBfRange: { min: 15, max: 20 },
    defaultWeeklyRateKg: 0.35,
    proportions: { shoulders: 0.95, waist: 0.42, hips: 0.52 },
  },
  bulky: {
    name: "bulky",
    label: "Bulky (High Muscle)",
    description: "Big and powerful, maximum size",
    Icon: DumbbellIcon,
    sex: "male",
    targetBfRange: { min: 16, max: 22 },
    defaultWeeklyRateKg: 0.3,
    proportions: { shoulders: 1.0, waist: 0.6, hips: 0.6 },
  },
  slim: {
    name: "slim",
    label: "Slim (Lean)",
    description: "Light and lean frame",
    Icon: FeatherIcon,
    sex: "female",
    targetBfRange: { min: 20, max: 22 },
    defaultWeeklyRateKg: 0.4,
    proportions: { shoulders: 0.5, waist: 0.3, hips: 0.45 },
  },
  curvy: {
    name: "curvy",
    label: "Curvy (Average)",
    description: "Fuller figure, natural curves",
    Icon: HeartIcon,
    sex: "female",
    targetBfRange: { min: 26, max: 31 },
    defaultWeeklyRateKg: 0.3,
    proportions: { shoulders: 0.55, waist: 0.32, hips: 0.72 },
  },
};

export function getBodyGoalOptions(sex: ProfileData["sex"]): SelectOption[] {
  const isFemale = sex === "female";
  return [
    {
      name: "lean",
      label: isFemale ? "Lean (20–22% BF)" : "Lean (10–15% BF)",
      description: "Visible abs • Good to great aesthetics",
      Icon: FlameIcon,
    },
    {
      name: "fit",
      label: isFemale ? "Fit (22–26% BF)" : "Fit (15–20% BF)",
      description: "Looks bigger in clothes • High absolute strength",
      Icon: ZapIcon,
    },
    {
      name: "average",
      label: isFemale ? "Average (26–31% BF)" : "Average (20–25% BF)",
      description: "Average lifestyle • Relaxed eating",
      Icon: HeartIcon,
    },
  ];
}

export function getTargetBfRange(bodyGoal: BodyGoal, sex?: ProfileData["sex"]) {
  const isFemale = sex === "female";
  if (bodyGoal === "ultra_lean") {
    return isFemale ? { min: 15, max: 19 } : { min: 6, max: 9 };
  }
  if (bodyGoal === "lean" || bodyGoal === "slim") {
    return isFemale ? { min: 20, max: 22 } : { min: 10, max: 15 };
  }
  if (bodyGoal === "fit" || bodyGoal === "athletic") {
    return isFemale ? { min: 22, max: 26 } : { min: 15, max: 20 };
  }
  if (bodyGoal === "average" || bodyGoal === "curvy") {
    return isFemale ? { min: 26, max: 31 } : { min: 20, max: 25 };
  }
  if (bodyGoal === "obese") {
    return isFemale ? { min: 32, max: 40 } : { min: 25, max: 35 };
  }
  if (bodyGoal === "severely_obese") {
    return isFemale ? { min: 40, max: 50 } : { min: 35, max: 45 };
  }
  return lookup(bodyGoalConfigs, bodyGoal)?.targetBfRange ?? { min: 12, max: 18 };
}

export function getTargetProportions(bodyGoal: BodyGoal): BodyProportions {
  return bodyGoalConfigs[bodyGoal].proportions;
}

export function estimateCurrentProportions(
  bfPercent: number,
  sex: ProfileData["sex"],
  waist?: number,
  hip?: number,
  height?: number,
  trainingExperience?: ProfileData["resistanceTrainingExperience"]
): BodyProportions {
  const muscleBonus =
    trainingExperience === "advanced"
      ? 0.15
      : trainingExperience === "intermediate"
      ? 0.08
      : trainingExperience === "beginner"
      ? 0.03
      : 0;

  if (sex === "male") {
    const fatFactor = Math.min(bfPercent, 45) / 100;
    return {
      shoulders: 0.75 + fatFactor * 0.25 + muscleBonus,
      waist: 0.38 + fatFactor * 0.8 - muscleBonus * 0.05,
      hips: 0.45 + fatFactor * 0.4,
    };
  }
  const fatFactor = Math.min(bfPercent, 50) / 100;
  if (waist && hip && height) {
    const heightCm = height * 100;
    const waistRatio = waist / heightCm;
    const hipRatio = hip / heightCm;
    return {
      shoulders: 0.5 + fatFactor * 0.2 + muscleBonus * 0.5,
      waist: Math.min(0.3 + waistRatio * 0.5 - muscleBonus * 0.03, 0.85),
      hips: Math.min(0.45 + hipRatio * 0.4, 0.9),
    };
  }
  return {
    shoulders: 0.5 + fatFactor * 0.2 + muscleBonus * 0.5,
    waist: 0.32 + fatFactor * 0.7 - muscleBonus * 0.03,
    hips: 0.5 + fatFactor * 0.45,
  };
}

export function mapBodyGoalToGoal(
  bodyGoal: BodyGoal,
  estimatedBfPercent: number
): ProfileData["goal"] {
  const { targetBfRange } = bodyGoalConfigs[bodyGoal];
  const midTarget = (targetBfRange.min + targetBfRange.max) / 2;

  if (
    estimatedBfPercent >= targetBfRange.min - 1 &&
    estimatedBfPercent <= targetBfRange.max + 2
  ) {
    return "maintain";
  }
  if (estimatedBfPercent > midTarget) return "lose";
  return "gain";
}

export function suggestTargetWeight(
  currentWeight: number,
  currentBfPercent: number,
  targetBfPercent: number
): number {
  const leanMass = currentWeight * (1 - currentBfPercent / 100);
  const target = leanMass / (1 - targetBfPercent / 100);
  return Math.round(target * 10) / 10;
}

export function estimateTimelineWeeks(
  currentWeight: number,
  currentBfPercent: number,
  targetBfPercent: number,
  weeklyRateKg: number
): number {
  const targetWeight = suggestTargetWeight(
    currentWeight,
    currentBfPercent,
    targetBfPercent
  );
  const deltaKg = Math.abs(currentWeight - targetWeight);
  if (weeklyRateKg <= 0) return 0;
  return Math.ceil(deltaKg / weeklyRateKg);
}

export function getDefaultWeeklyRateKg(bodyGoal: BodyGoal): number {
  return bodyGoalConfigs[bodyGoal].defaultWeeklyRateKg;
}

export function getBmiCategory(
  bmi: number,
  countryCode?: string
): "Underweight" | "Normal" | "Overweight" | "Obese" {
  const classification = getBmiClassification(bmi, { countryCode });
  switch (classification.category) {
    case "underweight":
      return "Underweight";
    case "normal":
      return "Normal";
    case "overweight":
      return "Overweight";
    case "obese":
      return "Obese";
  }
}

export function getBfCategoryKey(
  bfPercent: number,
  sex: ProfileData["sex"]
): PhysiqueArchetypeKey {
  return getLookForFat(sex, bfPercent);
}

export function getBfCategory(
  bfPercent: number,
  sex: ProfileData["sex"]
): "Ultra Lean" | "Lean" | "Fit" | "Average" | "Obese" | "Severely Obese" {
  switch (getBfCategoryKey(bfPercent, sex)) {
    case "ultra_lean":
      return "Ultra Lean";
    case "lean":
      return "Lean";
    case "fit":
      return "Fit";
    case "average":
      return "Average";
    case "obese":
      return "Obese";
    case "severely_obese":
      return "Severely Obese";
  }
}

/** Localized display copy for a physique archetype (data above stays English). */
export function getArchetypeText(key: PhysiqueArchetypeKey) {
  const a = PHYSIQUE_ARCHETYPES[key];
  return {
    label: t(`physique.${key}.label`, undefined, a.label),
    appearance: t(`physique.${key}.appearance`, undefined, a.appearance),
    pros: a.pros.map((p, i) => t(`physique.${key}.pros.${i}`, undefined, p)),
    cons: a.cons.map((c, i) => t(`physique.${key}.cons.${i}`, undefined, c)),
  };
}

/** Localized label for a `getBmiCategory` result. */
export function bmiCategoryLabel(category: ReturnType<typeof getBmiCategory>): string {
  return t(`health.bmiShort.${category.toLowerCase()}`, undefined, category);
}

/** Archetype details merged with localized display copy. */
export function localizedArchetype(key: string, fallback: PhysiqueArchetypeKey) {
  const a = lookup(PHYSIQUE_ARCHETYPES, key) ?? PHYSIQUE_ARCHETYPES[fallback];
  return { ...a, ...getArchetypeText(a.key) };
}
