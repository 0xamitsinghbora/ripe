import type { MacroNutrients, ProfileData } from "../../../shared/domain";

export const PHOTO_PROMPT = `You are a food identification expert. Look at this photo and identify the meal.

Consider all cuisines, including Indian, East Asian, Mediterranean, Latin American and Middle Eastern dishes.
Identify specific preparations (grilled, fried, steamed, raw, curry, etc).
List every distinct food you can see, with your best estimate of its weight in grams as served.
Use short, common English food names a nutrition database would know (for example "white rice", "chicken breast", "dal", "roti", "fried egg").

Respond with ONLY a valid JSON object, no other text:
{
  "name": "short name of the whole meal, e.g. Chicken Curry with Rice",
  "items": [{ "name": "food name", "grams": number }],
  "alternatives": ["up to 3 other plausible names for the whole meal"],
  "confidence": number between 0.0 and 1.0
}

If there is no food in the photo, return {"name": "", "items": [], "alternatives": [], "confidence": 0}.`;

export function foodEstimatePrompt(query: string): string {
  return `You are a nutrition expert. Give accurate macronutrients per 100 g for the food below.

Food: ${query}

Respond with ONLY a valid JSON object, no other text:
{
  "name": ${JSON.stringify(query)},
  "protein_per_100g": number,
  "fat_per_100g": number,
  "carbs_per_100g": number
}

Use standard food-composition data and account for the preparation if one is mentioned.`;
}

const GOAL_DESCRIPTIONS: Record<string, string> = {
  lose: "FAT LOSS & CUTTING (prioritize high protein to protect lean mass in a deficit, moderate fats, high-fibre complex carbohydrates).",
  gain: "MUSCLE GAIN & BULKING (high protein for muscle protein synthesis, ample complex carbs to fuel training and recovery, healthy calorie-dense fats).",
  maintain: "BODY RECOMPOSITION & MAINTENANCE (balanced macros for energy, performance and steady body composition).",
};

export function mealPlanPrompt(input: {
  profile?: ProfileData;
  targetCalories: number;
  mealsPerDay: number;
  dietaryPreference?: string;
  allergies: string[];
  /** Foods the user doesn't want (not allergies: a preference). */
  avoidFoods?: string[];
  monthlyBudget?: string;
  currencySymbol: string;
  isIndianRegion: boolean;
  targetMacros: MacroNutrients;
  goal: string;
}): string {
  const { profile, targetCalories, targetMacros: m, goal } = input;
  const diet =
    input.dietaryPreference && input.dietaryPreference !== "none"
      ? `\n- Dietary preference: ${input.dietaryPreference} (STRICT)`
      : "";
  const allergies = input.allergies.length
    ? `\n- STRICT ALLERGIES / RESTRICTIONS: completely exclude ${input.allergies.join(", ")} and anything derived from them.`
    : "";
  const dislikes = input.avoidFoods?.length
    ? `\n- FOODS THE USER DOESN'T WANT: leave out ${input.avoidFoods.join(", ")}; pick other foods instead.`
    : "";
  const budget = input.monthlyBudget
    ? `\n- Monthly grocery budget: ${input.monthlyBudget} (choose ingredients and recipes that fit it)`
    : "";
  const regional = input.isIndianRegion
    ? "\n- REGIONAL CUISINE (INDIA): prefer authentic, nutritious Indian staples (dal, roti, rice, paneer, soya chunks, poha, besan chilla, rajma, chole, eggs, homestyle chicken curry, curd, kachumber, seasonal sabzi, makhana, chaas) readily found in local markets."
    : "";
  const pct = (grams: number, kcalPerGram: number) =>
    Math.round(((grams * kcalPerGram) / Math.max(targetCalories, 1)) * 100);
  const c = input.currencySymbol;

  return `You are a certified sports nutritionist. Create a detailed one-day meal plan that strictly follows the user's macronutrient targets.

User profile:
- Primary goal: ${goal.toUpperCase()} — ${GOAL_DESCRIPTIONS[goal] ?? "BALANCED NUTRITION & HEALTH"}
- Sex: ${profile?.sex ?? "unknown"}
- Activity level: ${profile?.activityLevel ?? "moderately_active"}${diet}${allergies}${dislikes}${budget}${regional}

Requirements:
- Target daily energy: ${targetCalories} kcal
- Protein: ${m.protein} g (~${pct(m.protein, 4)}% of calories)
- Fat: ${m.fat} g (~${pct(m.fat, 9)}% of calories)
- Carbohydrates: ${m.carbs} g (~${pct(m.carbs, 4)}% of calories)
- Number of meals: ${input.mealsPerDay}
- Currency for costs: ${c}

Respond with ONLY a valid JSON object with this exact structure:
{
  "meals": [
    {
      "name": "meal name",
      "mealType": "breakfast" | "lunch" | "dinner" | "snack",
      "foods": [{ "name": "food", "grams": number, "macros": { "protein": number, "fat": number, "carbs": number }, "aisle": "protein" | "dairy" | "grain" | "veg" | "fruit" | "fat" | "other" }],
      "totalCalories": number,
      "estimatedCost": "${c}XX"
    }
  ],
  "totalCalories": number,
  "totalMacros": { "protein": number, "fat": number, "carbs": number },
  "notes": "how this plan serves the ${goal} goal",
  "budgetAnalysis": {
    "estimatedMonthlyTotal": "~${c}XXXX / mo",
    "budgetTier": "string",
    "costSavingTips": ["tip 1", "tip 2", "tip 3"]
  }
}

Totals must closely match the protein, fat, carbohydrate and calorie targets. Use realistic gram portions.`;
}

export function workoutPlanPrompt(input: {
  fitnessLevel: string;
  goal: string;
  daysPerWeek: number;
  equipment: string[];
  sessionMinutes: number;
}): string {
  return `You are a certified personal trainer. Create a weekly workout plan.

Client profile:
- Fitness level: ${input.fitnessLevel}
- Goal: ${input.goal}
- Training days per week: ${input.daysPerWeek}
- Available equipment: ${input.equipment.join(", ") || "bodyweight only"}
- Session duration: ${input.sessionMinutes} minutes

Respond with ONLY a valid JSON object with this exact structure:
{
  "days": [
    {
      "name": "Day 1 — descriptive name",
      "focus": "muscle groups or focus",
      "exercises": [
        { "name": "exercise", "sets": number, "reps": "e.g. 8-12 or 30s", "restSeconds": number, "notes": "form cue" }
      ]
    }
  ],
  "notes": "general programme notes"
}

Exactly ${input.daysPerWeek} days. Exercises suit a ${input.fitnessLevel} lifter, compounds before isolation, with progressive overload in mind.`;
}
