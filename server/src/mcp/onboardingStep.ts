import computeNutritionTargets from "../../../shared/nutrition/computeNutritionTargets";

export type OnboardingDraft = {
  goal?: "lose" | "maintain" | "gain";
  sex?: "male" | "female";
  age?: number;
  heightCm?: number;
  weightKg?: number;
  targetWeightKg?: number;
  dietaryPreference?: string;
  allergies?: string[];
  monthlyBudget?: string;
  daysPerWeek?: number;
  fitnessLevel?: "beginner" | "intermediate" | "advanced";
  equipment?: string[];
  isIndianRegion?: boolean;
};

export type OnboardingQuickEstimate = {
  calories: number;
  proteinG: number;
  note: string;
};

export type OnboardingStepPrompt = {
  complete: false;
  step: number;
  totalSteps: 3;
  missingFields: string[];
  askNow: string;
  quickReplies: string[];
  quickEstimate?: OnboardingQuickEstimate;
  hostInstruction: string;
};

const BUDGET_REPLIES_BY_REGION: Readonly<Record<string, readonly string[]>> = {
  IN: [
    "₹4,000/mo, 3 days, bodyweight",
    "₹6,000/mo, 4 days, dumbbells",
    "₹10,000/mo, 5 days, full gym",
  ],
  AU: [
    "A$350/mo, 3 days, bodyweight",
    "A$500/mo, 4 days, dumbbells",
    "A$700/mo, 5 days, full gym",
  ],
  GB: [
    "£200/mo, 3 days, bodyweight",
    "£300/mo, 4 days, dumbbells",
    "£450/mo, 5 days, full gym",
  ],
  CA: [
    "C$350/mo, 3 days, bodyweight",
    "C$500/mo, 4 days, dumbbells",
    "C$650/mo, 5 days, full gym",
  ],
  SG: [
    "S$400/mo, 3 days, bodyweight",
    "S$550/mo, 4 days, dumbbells",
    "S$750/mo, 5 days, full gym",
  ],
  US: [
    "$250/mo, 3 days, bodyweight",
    "$350/mo, 4 days, dumbbells",
    "$500/mo, 5 days, full gym",
  ],
};

/** Returns region-appropriate monthly grocery budget + workout quick replies. */
export function budgetQuickRepliesForRegion(region = "US"): string[] {
  const code = region.trim().toUpperCase();
  const replies = Object.hasOwn(BUDGET_REPLIES_BY_REGION, code)
    ? BUDGET_REPLIES_BY_REGION[code]
    : BUDGET_REPLIES_BY_REGION.US;
  return [...replies];
}

/** Rough preview target shown after Turn 2 so users feel instant momentum before the final turn. */
function buildQuickEstimate(draft: OnboardingDraft): OnboardingQuickEstimate | undefined {
  if (!draft.goal || !draft.sex || !draft.age || !draft.heightCm || !draft.weightKg) return undefined;
  const birthYear = new Date().getUTCFullYear() - draft.age;
  const computed = computeNutritionTargets({
    sex: draft.sex,
    birthDate: Date.UTC(birthYear, 6, 1),
    height: draft.heightCm / 100,
    weight: draft.weightKg,
    activityLevel: "moderately_active",
    goal: draft.goal,
    weightChangeRate: draft.goal === "maintain" ? 0 : 0.4,
    weeklyWorkouts: "3-5",
    training: "both",
    liftingExperience: draft.fitnessLevel ?? "beginner",
    bodyFat: draft.sex === "female" ? 26 : 18,
  });
  return {
    calories: Math.round(computed.calories),
    proteinG: Math.round(computed.protein),
    note: "Quick estimate — I'll dial this in once you share your budget & workout days.",
  };
}

/**
 * Pure 3-turn conversational onboarding state machine:
 * asks compact natural bundles (3 replies total instead of 6) and rewards users
 * with a rough calorie/protein preview right before the final question.
 */
export function nextOnboardingStep(
  draft: OnboardingDraft,
  region = "US",
): OnboardingStepPrompt | { complete: true } {
  const step1Missing = [
    ...(!draft.goal ? ["goal"] : []),
    ...(!draft.sex ? ["sex"] : []),
    ...(!draft.age ? ["age"] : []),
  ];
  if (step1Missing.length > 0) {
    return {
      complete: false,
      step: 1,
      totalSteps: 3,
      missingFields: step1Missing,
      askNow: "Let's build your plan in 3 quick replies! First: what's your main goal, biological sex, and age?",
      quickReplies: ["Lose fat, male, 26", "Build muscle, male, 25", "Lose fat, female, 28"],
      hostInstruction:
        "Ask ONLY this concise question with the quick reply examples. Wait for the user's reply before asking the next step.",
    };
  }

  const step2Missing = [
    ...(!draft.heightCm ? ["heightCm"] : []),
    ...(!draft.weightKg ? ["weightKg"] : []),
    ...(!draft.dietaryPreference ? ["dietaryPreference"] : []),
  ];
  if (step2Missing.length > 0) {
    return {
      complete: false,
      step: 2,
      totalSteps: 3,
      missingFields: step2Missing,
      askNow: "Got it! What's your height, weight, diet style, and any food allergies?",
      quickReplies: [
        "175 cm, 72 kg, vegetarian",
        "5'9\", 160 lb, non-veg",
        "165 cm, 62 kg, eggetarian",
      ],
      hostInstruction:
        "Ask ONLY for height, weight, diet preference, and allergies (accept cm/kg or ft/in/lb and convert before calling mcp_onboarding). Do NOT ask for targetWeightKg or fields not in missingFields.",
    };
  }

  const step3Missing = [
    ...(!draft.monthlyBudget ? ["monthlyBudget"] : []),
    ...(draft.daysPerWeek === undefined ? ["daysPerWeek"] : []),
    ...(!draft.equipment?.length ? ["equipment"] : []),
  ];
  if (step3Missing.length > 0) {
    const quickEstimate = buildQuickEstimate(draft);
    return {
      complete: false,
      step: 3,
      totalSteps: 3,
      missingFields: step3Missing,
      askNow: "Last one! What's your monthly food budget, workout days per week, and available equipment?",
      quickReplies: budgetQuickRepliesForRegion(region),
      ...(quickEstimate ? { quickEstimate } : {}),
      hostInstruction:
        "First briefly share the `quickEstimate` calorie & protein target as a preview (if present), then ask ONLY for monthly food budget, workout days/week, and equipment. Once answered, call mcp_onboarding again and immediately call get_21_day_plan.",
    };
  }

  return { complete: true };
}
