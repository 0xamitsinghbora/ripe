import type { KitchenAppliance, MacroNutrients, ProfileData } from "../../../shared/domain";

/**
 * The photo prompt. The model identifies foods and estimates their weight,
 * nothing else: nutrients come from food composition tables. For Indian food
 * it picks from `catalog` (IFCT 2017 foods and INDB recipes, "id | name"
 * lines), so the food is the table's own entry, not a name to search for.
 */
export function photoPrompt(catalog: string): string {
  return `You are a food identification expert for an Indian nutrition app. Look at this photo and identify the meal.

List every distinct food you can see, each on its own: a thali or combo is several items ("rajma" and "rice", not "rajma chawal").
For each food, estimate its weight in grams as served, from the plate, bowl and utensil sizes you can see. Where the list gives a piece weight ("1 idli = 25 g"), count the pieces and give "pieces" instead of grams.

If the food is in the INDIAN FOOD LIST below, give its "id" exactly as written and its name. Pick the entry closest to what you see (cooked dish, not raw ingredient). If no entry fits, leave "id" out and give a short common English name a nutrition database would know (for example "grilled chicken breast", "pasta with tomato sauce").
Do not estimate calories or nutrients.

Respond with ONLY a valid JSON object, no other text:
{
  "name": "short name of the whole meal, e.g. Rajma Chawal",
  "items": [{ "id": "indb:ASC165", "name": "rajma curry", "grams": number }, { "id": "indb:ASC096", "name": "roti", "pieces": number }],
  "alternatives": ["up to 3 other plausible names for the whole meal"],
  "confidence": number between 0.0 and 1.0
}

If there is no food in the photo, return {"name": "", "items": [], "alternatives": [], "confidence": 0}.

INDIAN FOOD LIST (id | name):
${catalog}`;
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
  const kitchen = profile?.kitchenAppliances?.length
    ? `
- Kitchen: ${describeKitchen(profile.kitchenAppliances)}. Choose dishes that can be made with this kitchen.`
    : "";
  const pct = (grams: number, kcalPerGram: number) =>
    Math.round(((grams * kcalPerGram) / Math.max(targetCalories, 1)) * 100);
  const c = input.currencySymbol;

  return `You are a certified sports nutritionist. Create a detailed one-day meal plan that strictly follows the user's macronutrient targets.

User profile:
- Primary goal: ${goal.toUpperCase()} — ${GOAL_DESCRIPTIONS[goal] ?? "BALANCED NUTRITION & HEALTH"}
- Sex: ${profile?.sex ?? "unknown"}
- Activity level: ${profile?.activityLevel ?? "moderately_active"}${diet}${allergies}${dislikes}${budget}${regional}${kitchen}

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

const APPLIANCE_NAMES: Record<KitchenAppliance, string> = {
  gas_stove: "gas stove",
  induction: "induction cooktop",
  pressure_cooker: "pressure cooker",
  mixer_grinder: "mixer grinder",
  fridge: "fridge",
  microwave: "microwave",
  oven: "oven or OTG",
  air_fryer: "air fryer",
  rice_cooker: "electric rice cooker",
  sandwich_maker: "sandwich maker or toaster",
  kettle: "electric kettle",
};

/** The appliances in words, and a warning when there is nothing to cook on. */
function describeKitchen(appliances: readonly KitchenAppliance[]): string {
  const names = appliances.map((a) => APPLIANCE_NAMES[a]).filter(Boolean);
  const hob = appliances.includes("gas_stove") || appliances.includes("induction");
  return `${names.join(", ") || "no appliances"}, plus ordinary pots, kadai, tawa and hand tools${
    hob ? "" : " (NO stove or induction: nothing can be cooked on a flame or hob)"
  }`;
}

const DIET_RULES: Record<string, string> = {
  vegetarian: "VEGETARIAN: no meat, poultry, fish, seafood or eggs. Dairy is fine.",
  veg: "VEGETARIAN: no meat, poultry, fish, seafood or eggs. Dairy is fine.",
  vegan: "VEGAN: no animal products at all (no dairy, ghee, curd, paneer, honey, eggs, meat or fish). Use oil instead of ghee.",
  eggetarian: "EGGETARIAN: eggs and dairy are fine; no meat, poultry, fish or seafood.",
  jain:
    "JAIN: vegetarian, and no onion, garlic, potato, carrot, radish, beetroot, ginger or other root vegetables, and no eggs. Use hing, dry ginger powder (saunth) and tomato for flavour.",
  pescatarian: "PESCATARIAN: fish and seafood are fine; no meat or poultry.",
  halal: "HALAL: only halal meat; no pork or alcohol.",
  kosher: "KOSHER: no pork or shellfish; never cook meat with dairy.",
};

/**
 * How to cook one planned meal. The plan already fixes the foods and their
 * cooked weights; the model only explains how to get there, for one person.
 */
export function mealRecipePrompt(input: {
  name: string;
  mealType?: string;
  foods: { name: string; grams: number }[];
  dietaryPreference: string;
  allergies: string[];
  /** What the user can cook with; unset: an ordinary Indian home kitchen. */
  appliances?: readonly KitchenAppliance[];
  languageName: string;
}): string {
  const foods = input.foods.map((f) => `- ${f.name}: ${Math.round(f.grams)} g`).join("\n");
  const diet = DIET_RULES[input.dietaryPreference] ? `\n- ${DIET_RULES[input.dietaryPreference]} (STRICT)` : "";
  const allergies = input.allergies.length
    ? `\n- STRICT ALLERGIES: completely exclude ${input.allergies.join(", ")} and anything made from them, including in tempering and garnish.`
    : "";

  return `You are a home cook from India writing a simple, reliable recipe for an Indian nutrition app.

Meal: ${input.name}${input.mealType ? ` (${input.mealType})` : ""}
The plan fixes these foods and the weight of each as eaten (cooked weight for cooked dishes), for ONE person:
${foods}

Rules:
- Explain how to make exactly these foods at these portions for one person. Do not add new dishes or sides. Foods eaten as they are (fruit, curd, milk, nuts) need no cooking: mention them in one short step or leave them out of the steps.
- Ingredients: list what to take out, as RAW amounts for this portion (for example cooked dal 200 g needs about 60 g raw dal; 2 rotis need about 60 g atta). Include oil or ghee, spices and salt. Keep oil or ghee to what the planned portion allows: 1 to 2 teaspoons for the whole meal unless a food is fried by nature.
- Use homestyle Indian methods. ${
    input.appliances?.length
      ? `The kitchen has ONLY: ${describeKitchen(input.appliances)}. Use nothing else (for example no pressure cooker if it is not listed: cook dal in a covered pot, soaked first, and give the longer time). Where an appliance listed makes a step quicker or uses less oil (air fryer, microwave), prefer it.`
      : "Assume an ordinary Indian home kitchen (gas stove, pressure cooker, mixer grinder, kadai, tawa)."
  } Give amounts in g, ml, tsp, tbsp, cups or pieces.
- Steps: short, in order, one action each, with times and visual cues ("until the oil separates", "3 whistles"). At most 10 steps.
- Tips: up to 3 short, practical tips (make ahead, tiffin, a quicker way). Can be empty.${diet}${allergies}
- Write every name, step and tip in ${input.languageName}. Keep numbers as digits.

Respond with ONLY a valid JSON object, no other text:
{
  "prepMinutes": number,
  "cookMinutes": number,
  "ingredients": [{ "name": "toor dal", "amount": "60 g" }],
  "steps": ["step 1", "step 2"],
  "tips": ["tip"]
}`;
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
