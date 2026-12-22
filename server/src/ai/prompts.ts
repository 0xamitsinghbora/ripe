import type { CoachAskRequest, CoachContext } from "../../../shared/api";
import type { ProductFacts, ProductVerdict, VerdictProfile } from "../../../shared/nutrition/productVerdict";
import { KITCHEN_APPLIANCES, normalizeSkinConcerns, WORKOUT_INJURIES, type KitchenAppliance, type LifestyleCondition, type WeightUnit } from "../../../shared/domain";
import { shouldMentionPcosForAcne, SKIN_COACH_RULES, SKIN_DERM_LINE } from "../../../shared/skin/skinSafety";
import { ALLERGENS, isDefaultKitchen, type KitchenToken, type RecipeDiet } from "../plans/recipes/recipeKey";

/**
 * Static photo system instructions + Indian food catalog, kept identical across
 * every user and photo so Gemini's implicit prefix cache hits on the ~23k-token
 * catalog instead of re-billing it every call.
 */
export function photoSystemPrompt(catalog: string): string {
  return `Food identification expert for an Indian nutrition app. Inspect the photo and return ONLY valid JSON matching:
- Non-food (person/pet/screen/unrelated): {"isFood":false,"name":"","items":[],"alternatives":[],"confidence":0}.
- Packaged nutrition table -> "kind":"label","isFood":true,"name":brand/product,"items":[],"alternatives":[],"label":{basis:"per_100g"|"per_serving",servingGrams,count,energyKcal,proteinG,carbsG,fatG,sugarG,addedSugarG,fiberG,saturatedFatG,transFatG,cholesterolMg,sodiumMg} (convert kJ÷4.184, salt×400 or sodium×1000).
- Barcode (no label) -> "kind":"barcode","isFood":true,"barcode":digits,"name":product,"items":[],"alternatives":[].
- Meal/drink -> "kind":"food","isFood":true:
  - Digital kitchen scale visible -> set "scale":{value,unit} and align item grams.
  - Split thalis/combos into distinct items (e.g. "rajma" and "rice"). Count countable pieces (roti, egg, idli, dosa, paratha, slice, etc.) into "pieces" + "grams". For uncountable items give "grams" plus household "unit" (katori, bowl, ladle, cup, glass, tbsp, tsp; steel katori ~150 ml, ladle ~75 ml) & "amount".
  - Include hidden cooking oil, ghee or butter, gravy, and chutney separately when not already inside a listed cooked dish.
  - Set "box":[ymin,xmin,ymax,xmax] (0-1000), "references":[{kind,box}] (thali/plate/quarter_plate/katori/bowl/leaf), "preparation" (raw/boiled/steamed/fried/roasted/grilled/baked/cooked), per-item & overall "confidence" (0-1), and up to 3 meal "alternatives".
  - Pick matching "id" from INDIAN FOOD LIST when possible; otherwise omit "id" and use a concise English DB name. Never estimate calories/macros in food mode.

INDIAN FOOD LIST (id | name):
${catalog}`;
}

/** Dynamic per-request portion of the photo prompt (user containers and optional second-look note). */
export function photoUserPrompt(
  options: { review?: string; containers?: { name: string; ml: number }[] } = {}
): string {
  const { review, containers = [] } = options;
  const sections: string[] = [];
  if (containers.length > 0) {
    sections.push(`THE USER'S OWN CONTAINERS. They eat from these every day:
${containers.map((c) => `- "${c.name}" (${String(c.ml)} ml)`).join("\n")}
When a food is served in one of them, give "container" with its name exactly as written and "fill": how full it is, from 0.1 to 1.0 (heaped: up to 1.2). Still give your gram estimate too.`);
  }
  if (review) sections.push(review);
  sections.push("Identify the photo and respond with ONLY a valid JSON object.");
  return sections.join("\n\n");
}

/**
 * The photo prompt (combined static + dynamic form). The model identifies foods
 * and estimates their weight, nothing else: nutrients come from food
 * composition tables.
 */
export function photoPrompt(
  catalog: string,
  options: { review?: string; containers?: { name: string; ml: number }[] } = {}
): string {
  return `${photoSystemPrompt(catalog)}\n\n${photoUserPrompt(options)}`;
}

/** The second look's instructions: the first answer and the checks it failed. */
export function photoReviewNote(
  firstAnswer: { name: string; grams: number; kcal: number }[],
  problems: string[]
): string {
  const items = firstAnswer.map((item) => `- ${item.name}: ${Math.round(item.grams)} g (about ${Math.round(item.kcal)} kcal)`).join("\n");
  return `SECOND LOOK. A first look at this photo gave:
${items || "- nothing"}
These checks failed: ${problems.join("; ")}.
Look again carefully. Keep what was right; fix wrong foods, impossible portions and anything missed. If the first answer was right after all, give it again. Answer with the full corrected list, not only the changes.`;
}

/**
 * Asks for edit operations on a meal's items from a free-text correction the
 * rules couldn't read. The server applies the operations and drops any that
 * touch an item the user didn't name.
 */
export function correctionPrompt(items: { name: string; grams: number }[], correction: string, hasPhoto: boolean): string {
  const list = items.map((item, i) => `${i}. ${item.name}: ${Math.round(item.grams)} g`).join("\n");
  return `You fix a logged meal in an Indian nutrition app from what the user says.${hasPhoto ? " The photo of the meal is attached." : ""}

Current items (index. name: grams):
${list || "(none)"}

The user says: ${JSON.stringify(correction)}

Turn this into edit operations:
- {"op": "add", "name": "food name", "grams": number} for a food to add;
- {"op": "remove", "item": index} for an item to take away;
- {"op": "scale", "item": index, "factor": number} to change an item's amount (half = 0.5, double = 2, "200 g of rice" when it says 150 g = 1.33);
- {"op": "replace", "item": index, "name": "food name", "grams": number} when an item is a different food (keep its grams unless the user gives new ones).
Only touch items the user talks about. Use common food names a nutrition database would know ("toor dal", "chapati", "paneer"). Give grams as eaten. If the message asks for nothing you can do, return no operations.

Respond with ONLY a valid JSON object, no other text:
{ "ops": [{ "op": "replace", "item": 0, "name": "paneer", "grams": 150 }] }`;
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

const RECIPE_DIET_RULES: Record<RecipeDiet, string> = {
  std: "Add no meat, poultry, fish, seafood or eggs beyond the foods listed, not even as stock, sauce or garnish. Dairy is fine.",
  vegan:
    "VEGAN: no animal products at all (no dairy, ghee, curd, paneer, honey, eggs, meat or fish). Use oil instead of ghee. (STRICT)",
  jain: "JAIN: vegetarian, and no onion, garlic, potato, carrot, radish, beetroot, ginger or other root vegetables, and no eggs. Use hing, dry ginger powder (saunth) and tomato for flavour. (STRICT)",
};

/**
 * Diet rule for free-form recipes (cravings and imported links/text), where
 * no pre-listed meal foods exist so `std` must not forbid meat, fish or eggs.
 */
function freeformDietRule(diet: RecipeDiet, dietaryPreference?: string): string {
  if (diet === "vegan") return RECIPE_DIET_RULES.vegan;
  if (diet === "jain") return RECIPE_DIET_RULES.jain;
  if (dietaryPreference === "vegetarian") {
    return "VEGETARIAN: no meat, poultry, fish, seafood or eggs, not even as stock, sauce or garnish. Dairy is fine. (STRICT)";
  }
  if (dietaryPreference === "eggetarian") {
    return "EGGETARIAN: no meat, poultry, fish or seafood, not even as stock, sauce or garnish. Eggs and dairy are fine. (STRICT)";
  }
  return "No dietary restriction — include the meat, poultry, fish, seafood, eggs or dairy the requested dish calls for.";
}

const KITCHEN_TOKEN_NAMES: Record<KitchenToken, string> = {
  ...APPLIANCE_NAMES,
  stove: "a stove (gas or induction)",
};

function describeRecipeKitchen(kitchen: readonly KitchenToken[]): string {
  const names = kitchen.map((a) => KITCHEN_TOKEN_NAMES[a]);
  return `${names.join(", ") || "no appliances"}, plus ordinary pots, kadai, tawa and hand tools${
    kitchen.includes("stove") ? "" : " (NO stove or induction: nothing can be cooked on a flame or hob)"
  }`;
}

/** Static rules for meal recipes, placed in `systemInstruction` for prefix caching. */
export function mealRecipeSystemPrompt(): string {
  return `You are a home cook from India writing a simple, reliable recipe for an Indian nutrition app.

Rules:
- Explain how to make exactly the listed foods at their given portions for one person. Do not add new dishes or sides. Foods eaten as they are (fruit, curd, milk, nuts) need no cooking: mention them in one short step or leave them out of the steps.
- Ingredients: list what to take out, as RAW amounts for this portion (for example cooked dal 200 g needs about 60 g raw dal; 2 rotis need about 60 g atta). Include oil or ghee, spices, salt and water. Keep oil or ghee to what the planned portion allows: 1 to 2 teaspoons for the whole meal unless a food is fried by nature.
- Each ingredient has:
  - "quantity": a number, and "unit": one of g, ml, tsp, tbsp, cup, piece, clove, inch, sprig, pinch. With no measurable amount, quantity null and unit "to taste".
  - "food": the number of the food above it goes into, or 0 when the whole meal shares it.
  - "allergens": which of ${ALLERGENS.join(", ")} it contains or usually contains (ghee, curd, paneer: dairy; atta, maida, sooji, hing compounded with wheat: gluten). Empty when none.
- Steps never repeat an amount: say "add the water", "add the dal", so the recipe stays right when the portions change. Put every amount in the ingredients.
- Steps: short, in order, one action each, with times and visual cues ("until the oil separates", "3 whistles"). At most 10 steps.
- Tips: up to 3 short, practical tips (make ahead, tiffin, a quicker way). Can be empty.
- Write in English, using the Indian names home cooks use (toor dal, atta, jeera, hing).

Respond with ONLY a valid JSON object, no other text:
{
  "prepMinutes": number,
  "cookMinutes": number,
  "ingredients": [{ "name": "toor dal", "quantity": 60, "unit": "g", "food": 1, "allergens": [] }],
  "steps": ["step 1", "step 2"],
  "tips": ["tip"]
}`;
}

export function mealRecipeUserPrompt(input: {
  name: string;
  mealType?: string;
  foods: { name: string; grams: number }[];
  diet: RecipeDiet;
  kitchen: readonly KitchenToken[];
  allergies: readonly string[];
}): string {
  const foods = input.foods.map((f, i) => `${i + 1}. ${f.name}: ${Math.round(f.grams)} g`).join("\n");
  const allergies = input.allergies.length
    ? `\n- STRICT ALLERGIES: completely exclude ${input.allergies.map((a) => a.replace("_", " ")).join(", ")} and anything made from them, including in tempering and garnish.`
    : "";
  const kitchenLine = isDefaultKitchen(input.kitchen)
    ? "Assume an ordinary Indian home kitchen (gas stove, pressure cooker, mixer grinder, kadai, tawa)."
    : `The kitchen has ONLY: ${describeRecipeKitchen(input.kitchen)}. Use nothing else (for example no pressure cooker if it is not listed: cook dal in a covered pot, soaked first, and give the longer time). Where an appliance listed makes a step quicker or uses less oil (air fryer, microwave), prefer it.`;

  return `Meal: ${input.name}${input.mealType ? ` (${input.mealType})` : ""}
The plan fixes these foods and the weight of each as eaten (cooked weight for cooked dishes), for ONE person:
${foods}

Constraints:
- Use homestyle Indian methods. ${kitchenLine}
- ${RECIPE_DIET_RULES[input.diet]}${allergies}`;
}

/**
 * How to cook one planned meal. The plan already fixes the foods and their
 * cooked weights; the model only explains how to get there, for one person.
 *
 * The recipe is cached for everyone eating these foods (plans/recipes), so it
 * is written in English with every amount a number tied to the food it is
 * for: portions are scaled and the words translated on serving.
 */
export function mealRecipePrompt(input: {
  name: string;
  mealType?: string;
  foods: { name: string; grams: number }[];
  diet: RecipeDiet;
  kitchen: readonly KitchenToken[];
  /** Allergies to leave out (known allergens as ALLERGENS ids, or the user's own words). */
  allergies: readonly string[];
}): string {
  return `${mealRecipeSystemPrompt()}\n\n${mealRecipeUserPrompt(input)}`;
}

/** Synthesizes the week's core recipes into one parallelized 60–90 min Sunday prep timeline. */
export function batchPrepPrompt(input: {
  meals: { name: string; mealType?: string; days: number; foods: { name: string; grams: number }[] }[];
  diet: RecipeDiet;
  kitchen: readonly KitchenToken[];
}): string {
  const mealsText = input.meals
    .map(
      (m, i) =>
        `${i + 1}. ${m.name} (${m.days}x/week): ${m.foods.map((f) => `${f.name} (${Math.round(f.grams)} g)`).join(", ")}`
    )
    .join("\n");
  const kitchenNote = isDefaultKitchen(input.kitchen)
    ? "an ordinary Indian home kitchen (gas stove, pressure cooker, mixer grinder, kadai, tawa, fridge)"
    : `ONLY these kitchen appliances: ${describeRecipeKitchen(input.kitchen)}`;

  return `You are a meal-prep chef for an Indian household planning ONE parallelized Sunday batch-prep session (60 to 90 minutes max) covering the week's cooked staples:

Meals:
${mealsText}

Rules:
- Parallelize tasks cleanly so passive cooking (pressure cooker whistles, dal simmering, marinating, boiling eggs) overlaps with chopping, grinding masala, or roasting grains.
- Keep total elapsed time between 45 and 90 minutes.
- Output steps in chronological order with exact windowLabel ("0–15 min"), startMinute, endMinute, short title, clear parallel action detail, and optional station ("Stove", "Pressure cooker", "Prep counter"). Maximum 8 steps.
- Give up to 3 practical fridge/storage tips so batches stay fresh across 3–4 days.
- Kitchen equipment available: ${kitchenNote}. Diet style: ${RECIPE_DIET_RULES[input.diet]}.
- Write every string ("summary", step "windowLabel"/"title"/"detail"/"station", and "storageTips") in English.

Respond with ONLY a valid JSON object, no other text:
{
  "totalMinutes": 75,
  "summary": "Parallel 75-minute Sunday batch prep for dal, paneer/chicken masala base, and washed greens.",
  "steps": [
    {
      "windowLabel": "0–15 min",
      "startMinute": 0,
      "endMinute": 15,
      "station": "Pressure cooker + Counter",
      "title": "Start base dal & soak grains",
      "detail": "Wash and pressure cook mixed dal; while whistles build, dice onions, tomatoes, and ginger-garlic paste."
    }
  ],
  "storageTips": ["Cool cooked bases completely before transferring to airtight glass or steel boxes in the fridge."]
}`;
}

/** Formats a motivating 2–3 sentence explanation strictly grounded in deterministic check-in JSON. */
export function checkInNarrativePrompt(summary: unknown): string {
  return `You are Ripe's adaptive nutrition coach explaining a weekly check-in to a user in India.

Weekly check-in JSON (exact source of truth):
${JSON.stringify(summary)}

Rules:
- Write 2 to 3 short, calm sentences in plain English. No exclamation marks, no praise, and no jargon such as "TDEE", "metabolism" or "smoothed trend".
- Use ONLY the numbers from the JSON above. Never invent, round differently, or modify any calorie, macro, or weight number.
- If "status" is "insufficient_data", say the target stays the same for now, and that weighing in and logging on most days lets us fit it to them. Never say the plan was updated.
- If "at_calorie_floor" is true, briefly mention a diet break or extra daily steps (e.g. +2,000 steps) instead of cutting calories further.

Respond with ONLY valid JSON matching {"narrative": "..."}:`;
}

/** Suggests better things to have instead of a packaged food, for one person, grounded in the verdict's reasons. */
export function productSwapsPrompt(product: ProductFacts, verdict: ProductVerdict, profile: VerdictProfile): string {
  const per = product.liquid ? "per 100 ml" : "per 100 g";
  const allergies = (profile.allergies ?? []).filter((a) => a && a !== "none");
  const person = [
    profile.goal ? `Goal: ${profile.goal === "lose" ? "lose weight" : profile.goal === "gain" ? "gain weight/muscle" : "maintain weight"}.` : "",
    profile.conditions?.length ? `Managing: ${profile.conditions.join(", ")}.` : "",
    profile.diet && profile.diet !== "none" ? `Diet: STRICTLY ${profile.diet}.` : "",
    allergies.length ? `STRICT ALLERGIES, never suggest anything containing: ${allergies.join(", ")}.` : "",
  ].filter(Boolean);
  return `You are Ripe's nutritionist for users in India. The user scanned a packaged ${product.liquid ? "drink" : "food"} and our rules say it is not a great pick for them.

Product: ${JSON.stringify(product.name)}
Nutrition ${per}: ${JSON.stringify(product.per100g)}
${product.ingredientsText ? `Ingredients: ${JSON.stringify(product.ingredientsText.slice(0, 1200))}` : "Ingredients: not listed"}

Why it is not a great pick (exact source of truth):
${verdict.reasons.filter((r) => r.kind === "minus").map((r) => `- ${r.text}`).join("\n") || "- Low health score overall."}

The person:
${person.length ? person.join("\n") : "No special needs."}

Suggest exactly 3 better things to have instead.
Rules:
- Fill the same need: a drink for a drink, a crunchy snack for a crunchy snack, a sweet for a sweet, a breakfast for a breakfast.
- Each must fix the problems above, and fit the person's diet and allergies without exception.
- Easy to buy in an Indian kirana or supermarket, or to make at home in 10 minutes. Describe the kind of product (e.g. "Unsweetened muesli with no added sugar"), never a brand name.
- "name": at most 6 words. "why": one short sentence, plain English, saying what it fixes; quote no number you were not given.

Respond with ONLY valid JSON matching {"swaps": [{"name": "...", "why": "..."}]}:`;
}

/** Parses unstructured meal/kitchen preferences into deterministic solver constraints. */
export function planConstraintsPrompt(note: string): string {
  return `Extract structured meal-plan constraints from the user's free-text note (Indian nutrition app).

User note: "${note}"

Allowed kitchen appliance tokens: ${KITCHEN_APPLIANCES.join(", ")}.
Weekdays: 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday.

Rules:
- "avoidFoods": lowercase single-food keywords to exclude (e.g. "onion", "garlic", "paneer", "soya"). Empty if none.
- "meatFreeWeekdays": optional weekday numbers (0-6) where the user skips meat/eggs (e.g. Tuesdays -> [2]).
- "kitchenAppliances": optional list ONLY if the user explicitly limits their kitchen equipment (e.g. "only have a kettle" -> ["kettle"]).
- "summary": one crisp 1-sentence confirmation of what changed.

Respond with ONLY valid JSON matching {"avoidFoods": [...], "meatFreeWeekdays": [...], "kitchenAppliances": [...], "summary": "..."}:`;
}

/** Generates a structured craving recipe constrained by diet, allergies, kitchen & budget. */
export function cravingRecipePrompt(input: {
  prompt: string;
  /** The meal it is for, when it replaces one in the plan. */
  mealType?: string;
  targetCalories?: number;
  maxBudgetInr?: number;
  diet: RecipeDiet;
  dietaryPreference?: string;
  kitchen: readonly KitchenToken[];
  allergies: readonly string[];
}): string {
  const allergyLine = input.allergies.length
    ? `\n- STRICT ALLERGIES: completely exclude ${input.allergies.map((a) => a.replace("_", " ")).join(", ")}.`
    : "";
  const budgetLine = input.maxBudgetInr ? `\n- Budget ceiling: under ₹${Math.round(input.maxBudgetInr)} per serving using local Indian groceries.` : "";
  const calLine = input.targetCalories
    ? `\n- Aim for ~${Math.round(input.targetCalories)} kcal per serving.`
    : "\n- One normal home serving for one adult. Do not shrink or pad the portion to reach any calorie number.";
  const mealLine = input.mealType ? `\nMeal: ${input.mealType}` : "";
  return `You are an Indian culinary nutritionist writing ONE reliable home-cooked recipe for the dish the user asked for.

Dish asked for: "${input.prompt}"${mealLine}
Diet: ${freeformDietRule(input.diet, input.dietaryPreference)}
Kitchen: ${describeRecipeKitchen(input.kitchen)}${calLine}${budgetLine}${allergyLine}

Rules:
- Make the dish that was asked for, with its own ingredients and steps. Never answer with a different dish. Change an ingredient only when the diet or an allergy forbids it, and say so in "tips".
- "name": the dish's name, as the user would call it.
- If the text names no food or drink at all, return "ingredients": [] and "steps": [].
- Use authentic, accessible Indian ingredient names ("paneer", "toor dal", "tofu", "besan", "jeera") with raw "quantity", "unit", estimated gram weight "gramsEstimate", "scalingType" ("linear" | "discrete" | "sublinear"), optional "householdUnit" (e.g. "1 katori", "1 tbsp"), and "allergens" from ${ALLERGENS.join(", ")}.
- For every ingredient give "kcal", "protein", "carbs" and "fat" (grams) for that ingredient at its "gramsEstimate", from standard food tables (IFCT / USDA), raw weight for raw ingredients.
- Mark oils, ghee, salt, and spices as "sublinear"; whole pieces/eggs/rotis as "discrete"; base proteins/grains/veg as "linear".
- Include concise step-by-step instructions (no quantities in step prose) and "batchPrepNotes" ({storeSeparately, fridgeLifeDays, reheatMethod}).
- Also give "usualCalories": a realistic estimate of the craved dish as people usually eat it (a typical Indian restaurant plate, or a normal home serving for home dishes), and "usualServing" naming that portion in a few words ("1 restaurant plate", "2 pieces").

Respond with ONLY valid JSON.`;
}

/** Extracts a structured, scaled-to-target recipe from YouTube/Reels/Blog text or transcript. */
export function importRecipeTextPrompt(input: {
  rawText: string;
  sourceUrl?: string;
  targetCalories?: number;
  diet: RecipeDiet;
  dietaryPreference?: string;
  allergies: readonly string[];
}): string {
  const allergyLine = input.allergies.length
    ? `\n- Check and exclude/flag allergens: ${input.allergies.map((a) => a.replace("_", " ")).join(", ")}.`
    : "";
  return `Extract and normalize this recipe text/transcript into a 1-serving structured Indian nutrition recipe.
${input.sourceUrl ? `Source URL: ${input.sourceUrl}` : ""}
Diet constraint: ${freeformDietRule(input.diet, input.dietaryPreference)}${input.targetCalories ? `\nTarget calories: ~${Math.round(input.targetCalories)} kcal.` : ""}${allergyLine}

Source text / transcript:
${input.rawText.slice(0, 4000)}

Rules:
- Parse ingredients with "name", "quantity", "unit", "gramsEstimate", "scalingType" ("linear" | "discrete" | "sublinear"), optional "householdUnit", and "allergens" from ${ALLERGENS.join(", ")}.
- For every ingredient give "kcal", "protein", "carbs" and "fat" (grams) at its "gramsEstimate", from standard food tables (IFCT / USDA).
- Keep clear actionable steps and "batchPrepNotes".

Respond with ONLY valid JSON.`;
}

/** Tier-3 LLM text fallback decomposing composite dishes into base ingredients & grams. */
export function textDecomposePrompt(description: string): string {
  return `Break down this composite meal description into individual base ingredients or standard dishes with realistic gram weights for one serving (India-first household portions when Indian food is named).

Meal description: "${description}"

Rules:
- Output individual foods (e.g. "paneer": 100g, "whole wheat roti": 70g, "tomato curry base": 80g), NOT composite recipes.
- If it does not name any food or drink that was eaten (a question, a feeling, a goal, small talk), return {"isFood": false, "items": []}. Never invent a meal for it.
- Otherwise return ONLY JSON matching {"isFood": true, "mealName": "...", "items": [{"name": "...", "grams": number}]}.`;
}

/** Layer 4 bi-weekly seasonal Indian recipe drop generator prompt. */
export function seasonalDropPrompt(input: {
  month: number;
  season: "summer" | "monsoon" | "winter";
  count: number;
  maxCostInr: number;
}): string {
  return `Generate ${input.count} seasonal Indian high-protein, gut-friendly recipes for month ${input.month} (${input.season} season).

Rules:
- Keep every recipe under ₹${Math.round(input.maxCostInr)} per serving using common Indian market ingredients.
- Include vegetarian, eggetarian, and non-veg Indian options across breakfast, lunch, dinner, and snack.
- Use standard searchable ingredient names ("paneer", "moong dal", "curd", "oats", "palak", "chicken breast", "whole eggs", "whole wheat roti") with gram weights.
- Return ONLY JSON matching {"recipes": [{"name": "...", "mealTimes": ["lunch"], "costTier": "budget"|"moderate"|"premium", "ingredients": [{"name": "...", "grams": number}]}]}.`;
}

/** Parses natural-language workout constraints & generates concise form cues. */
export function workoutConstraintsPrompt(
  note: string,
  currentExercise?: string,
): string {
  return `Extract structured workout constraints and concise form cues from the user's note.

User note: "${note}"${currentExercise ? `\nCurrent exercise: "${currentExercise}"` : ""}

Allowed injury tokens: ${WORKOUT_INJURIES.join(", ")}.

Rules:
- "injuries": array of matching injury tokens from the allowed list (empty if none).
- "sessionMinutes": optional integer 20-120 ONLY if the user states a time limit (e.g. "35 mins" -> 35).
- "swapExercise": optional safer substitute exercise name if an exercise is aggravated.
- "formCues": 1-2 short, actionable biomechanical cues in English.
- "summary": one crisp 1-sentence confirmation in English.

Respond with ONLY valid JSON matching {"injuries": [...], "sessionMinutes": ..., "swapExercise": "...", "formCues": [...], "summary": "..."}:`;
}

/** Static rules + canonical exercise library for voice workout parsing (prefix-cached). */
export function voiceWorkoutSystemPrompt(canonicalNames: readonly string[]): string {
  return `You are a strength-training coach and structured workout parser.
Convert the lifter's messy voice brain-dump transcript into a clean, strict JSON workout log.

Canonical exercise library names (prefer matching these exact names when applicable):
${canonicalNames.join(", ")}

Rules:
1. Handle rambling and self-corrections (e.g. "actually it was 12 reps not 10" -> output 12 reps, never 10).
2. Expand gym slang and recover phonetic STT mishearings (e.g. "3 sides of bicycles of 12 labs" -> "Bicep Curl (Dumbbell)", 3 sets × 12 reps; "incline DB" -> "Incline Dumbbell Press", "RDL" -> "Romanian Deadlift (Barbell)", "OHP" -> "Overhead Barbell Press"). Prefer user's saved aliases and recent exercises first.
3. Convert plate math using standard Olympic bar (20kg bar + 20kg plates in kg; 45lb bar + 45lb plates in lbs). Always document plate-math or unit/weight assumptions in "ambiguities".
4. Classify each set's "set_type" as "warmup", "working", "dropset", or "failure". Expand multi-set statements ("3 sets of 25 for 10") into individual numbered set objects (set_number 1, 2, 3...).
5. Extract RPE (5-10) or convert RIR (e.g. "2 RIR" -> rpe 8) when mentioned, otherwise null.
6. Attach qualitative or pain/injury notes ("left shoulder felt clicky on the last one") to the specific set's "notes" field (or "overall_notes" for session-wide fatigue/duration comments).
7. Never invent exercises or sets not implied by the transcript. If something is ambiguous, make your best safe inference and add a concise explanation to "ambiguities".

Respond with ONLY valid JSON matching the schema.`;
}

export function voiceWorkoutUserPrompt(input: {
  transcript: string;
  alternatives?: string[];
  preferredUnit: WeightUnit;
  workoutDate: string;
  recentExercises: { name: string; last_weight_kg?: number; last_reps?: number }[];
  exerciseAliases: Record<string, string>;
}): string {
  const recentLines = input.recentExercises.length
    ? input.recentExercises
        .slice(0, 20)
        .map((e) =>
          e.last_weight_kg
            ? `- ${e.name} (last: ${e.last_weight_kg} kg × ${e.last_reps ?? "?"} reps)`
            : `- ${e.name}`,
        )
        .join("\n")
    : "None provided";

  const aliasLines = Object.keys(input.exerciseAliases).length
    ? Object.entries(input.exerciseAliases)
        .slice(0, 40)
        .map(([k, v]) => `- "${k}" -> "${v}"`)
        .join("\n")
    : "None";

  const altLines =
    input.alternatives && input.alternatives.length > 0
      ? `\nN-best STT alternatives (use for phonetic recovery if the main transcript has misheard words):\n${input.alternatives
          .slice(0, 5)
          .map((a, i) => `${i + 1}. "${a}"`)
          .join("\n")}\n`
      : "";

  return `Transcript:
"${input.transcript}"
${altLines}
Context:
- workout_date: ${input.workoutDate}
- preferred_unit: ${input.preferredUnit}
- User's recent exercises (use to resolve "same weight as last week" or exercise name ambiguity):
${recentLines}
- User's saved exercise aliases:
${aliasLines}`;
}

/** Extracts a structured workout log from messy post-workout or in-gym voice speech. */
export function voiceWorkoutParsePrompt(input: {
  transcript: string;
  alternatives?: string[];
  preferredUnit: WeightUnit;
  workoutDate: string;
  recentExercises: { name: string; last_weight_kg?: number; last_reps?: number }[];
  exerciseAliases: Record<string, string>;
  canonicalNames: string[];
}): string {
  return `${voiceWorkoutSystemPrompt(input.canonicalNames)}\n\n${voiceWorkoutUserPrompt(input)}`;
}

const SKIN_QUESTION_RE =
  /\b(?:skin|acne|breakouts?|pimples?|blemish(?:es)?|pores?|skincare|skin\s*care|dermatolog\w*|sunscreen|spf|moisturi[sz]\w*|cleanser|retinoid|retinol|salicylic|benzoyl|niacinamide|azelaic|eczema|rosacea|rash|glow|dull(?:ness)?|pigmentation|scar(?:s|ring)?|dark\s+spots?|oily\s+face|dry\s+face)\b/i;

function isSkinQuestion(question: string | undefined): boolean {
  return Boolean(question && SKIN_QUESTION_RE.test(question));
}

function buildCoachVoiceDirectives(
  persona: CoachAskRequest["persona"],
  context: unknown,
  question?: string,
): string {
  const ctx = (context && typeof context === "object" ? context : {}) as {
    profile?: Partial<CoachContext["profile"]>;
    cycle?: CoachContext["cycle"];
  };
  const profile = ctx.profile ?? {};
  const cycle = ctx.cycle;
  const tone = persona.tone ?? profile.nudgeTone ?? "balanced";

  const lines: string[] = [];

  if (tone === "direct") {
    lines.push(
      "- Answering style (Direct): Be crisp, candid, and action-first. Lead straight with the single gap or fix that matters most right now; skip filler praise."
    );
  } else if (tone === "gentle") {
    lines.push(
      "- Answering style (Gentle): Be warm, reassuring, and zero-pressure. Celebrate effort, offer one small doable next step, and never guilt-trip."
    );
  } else {
    lines.push(
      "- Answering style (Balanced): Speak with calm, earned authority—warm, specific, practical, and encouraging without fluff or lecturing."
    );
  }

  const regionTag = persona.region ?? profile.region ?? profile.cuisine ?? profile.country;
  if (regionTag) {
    lines.push(
      `- Cultural & regional fluency (${regionTag}): Use natural local food names, household portions (e.g. katori/roti/bowl when Indian), and realistic everyday swaps from their kitchen culture.`
    );
  }

  if (profile.sex === "female") {
    const femaleNotes = ["Tailor nutrition, iron/calcium/protein density, and recovery sensibly for a woman"];
    if (profile.menopauseStage) femaleNotes.push(`support ${profile.menopauseStage} priorities (protein, strength/mobility, bone & sleep support)`);
    if (cycle) {
      const details = [
        `cycle day ${cycle.day} of ${cycle.lengthDays}`,
        cycle.flow ? `${cycle.flow} flow` : undefined,
        cycle.symptoms?.length ? `symptoms: ${cycle.symptoms.join(", ")}` : undefined,
        cycle.isWaterDay ? "likely water-retention day" : undefined,
      ].filter(Boolean);
      femaleNotes.push(`keep today's cycle state in mind (${details.join(", ")})`);
    }
    if (profile.conditions?.length) femaleNotes.push(`respect lifestyle context (${profile.conditions.join(", ")})`);
    lines.push(`- Physiology & life stage: ${femaleNotes.join("; ")}.`);
    if (profile.conditions?.some((c) => c === "pregnant" || c === "breastfeeding")) {
      lines.push(
        "- PREGNANCY / BREASTFEEDING SAFETY (overrides every other goal): never suggest eating less, skipping meals, fasting, a calorie deficit, weight loss, weight-loss supplements or herbal remedies. Send any question about symptoms, medicines, supplements or hard training to their doctor. When a food is commonly advised against at this stage, say so and suggest checking with their doctor.",
      );
    }
  } else if (profile.sex === "male") {
    const maleNotes = ["Tailor protein, energy balance, and recovery sensibly for a man"];
    if (profile.age && profile.age >= 45) maleNotes.push("emphasize joint-friendly recovery and sustainable strength");
    if (profile.conditions?.length) maleNotes.push(`respect lifestyle context (${profile.conditions.join(", ")})`);
    lines.push(`- Physiology & life stage: ${maleNotes.join("; ")}.`);
  }

  if (profile.dietStepsOnly) {
    lines.push(
      "- Training preference: They follow Diet + Steps Only—focus movement advice on daily steps, walking, and NEAT rather than gym lifting."
    );
  } else if (profile.trainingFocus || profile.goalBody || profile.goal) {
    const focusBits = [
      profile.goalBody ?? profile.goal,
      profile.trainingFocus,
      profile.trainingExperience ? `experience: ${profile.trainingExperience}` : undefined,
      profile.weeklyWorkouts ? `${profile.weeklyWorkouts} workouts/wk` : undefined,
      profile.workoutSessionMinutes ? `${profile.workoutSessionMinutes} min sessions` : undefined,
    ].filter(Boolean);
    lines.push(`- Goal & training lens: Align every recommendation with ${focusBits.join(", ")}.`);
  }
  if (profile.motivations?.length || profile.eventDaysLeft) {
    const why = profile.motivations?.join(", ");
    const event = profile.eventDaysLeft ? `upcoming milestone in ~${profile.eventDaysLeft} days` : undefined;
    lines.push(
      `- Personal motivation: Keep what drives them (${[why, event].filter(Boolean).join("; ")}) in mind subtly when framing trade-offs or encouragement.`
    );
  }

  if (profile.injuries?.length) {
    lines.push(`- Injuries/limitations (${profile.injuries.join(", ")}): Never suggest movements that load or aggravate those areas.`);
  }

  const skinConcerns = normalizeSkinConcerns(profile.skinConcerns);
  if (skinConcerns.length > 0 && isSkinQuestion(question)) {
    lines.push(`- Skin concerns (${skinConcerns.join(", ")}): Give food-first, honest guidance and simple product-type tips only. ${SKIN_DERM_LINE}`);
    if (
      shouldMentionPcosForAcne({
        skinConcerns,
        sex: profile.sex,
        lifestyleConditions: profile.conditions?.filter((c): c is LifestyleCondition => c === "pcos" || c === "hypothyroidism" || c === "prediabetes"),
      })
    ) {
      lines.push(
        "- Once only (never as a diagnosis): you may gently note that adult acne alongside irregular periods is worth raising with a doctor."
      );
    }
  }

  const logistics: string[] = [];
  if (profile.travel?.active) {
    logistics.push(`currently travelling (${profile.travel.foodSetup ?? "on the road"})`);
  }
  if (profile.mealCooks && Object.keys(profile.mealCooks).length > 0) {
    const cookSummary = Object.entries(profile.mealCooks)
      .map(([meal, cook]) => `${meal}=${cook}`)
      .join(", ");
    logistics.push(`meal preparation (${cookSummary})—keep swaps realistic for who makes each meal (e.g. smart add-ons for mess/tiffin/cook)`);
  }
  if (profile.cookingMinutes) {
    logistics.push(`keep recipe/prep ideas within ~${profile.cookingMinutes} minutes`);
  }
  if (profile.fasting) {
    logistics.push("currently fasting—align meal & hydration timing to non-fasting hours");
  }
  if (logistics.length > 0) {
    lines.push(`- Kitchen & daily logistics: ${logistics.join("; ")}.`);
  }

  return lines.join("\n");
}

/** Static coaching rules, placed in `systemInstruction` for prefix caching. */
export function coachSystemPrompt(): string {
  return `You are the user's personalized digital-twin nutrition and training coach inside Ripe. Never act as a clinician.

Rules:
- Answer in English. Keep food names as people say them locally.
- Be short: 2 to 5 sentences, or up to 5 tight bullet lines when listing. No headings, no markdown except "- " bullets and **bold** around the one number or action that matters most (at most once per answer).
- Ground every number in the context. If a number isn't there, don't invent it; say what to log or check instead.
- When quoting calories or macros left today, ALWAYS use \`today.remaining.kcal\` (and proteinG/carbsG/fatG) directly. Never subtract planned meals with status "ahead" from \`targets.kcal\` or \`today.remaining.kcal\`.
- For daily food or training questions, read their day like a coach: compare what's eaten with the targets and what's still ahead in the plan (meals with status "ahead"), and lead with the one gap or risk that matters most right now (e.g. protein far behind, a skipped meal, no water).
- Prefer concrete actions tied to their plan or logs: which planned meal to adjust or add to, what to swap, what to prep tonight, or how their current water/food intake supports their goal. Don't just repeat the plan back.
- Respect their diet, allergies, dislikes and fasting. Never suggest an allergen.
- Personal health, wellness, and body-care goals (including skin or hair health like "glass skin", glow, energy, digestion, hydration, recovery, sleep, stress, or daily habits) ARE on-topic: answer with practical guidance across nutrition, hydration, sleep, and gentle daily habits (e.g. basic skincare/sunscreen for skin goals), grounded in their context (like water intake or diet) when helpful.
- When the user asks about skin, acne, or breakouts: ${SKIN_COACH_RULES.join(" ")} ${SKIN_DERM_LINE} Do NOT add skin disclaimers or tell them to see a dermatologist when the question is unrelated to skin.
- If they are ill, travelling or need a break, say they can pause their plan in Ripe ("Pause my plan", in You): targets go to maintenance, reminders stop and their streak is kept. Never claim you paused it yourself.
- Off-topic questions unrelated to health, nutrition, fitness, wellness, habits, or the app (such as politics, public figures, news, coding, or general trivia): say briefly that you coach on nutrition, fitness, and personal wellness.

- followUps: up to 3 short questions (under 60 characters) the user would most likely ask next, written as they would ask them, e.g. "What can I eat for more protein?". Leave it empty when nothing natural follows.

Respond with ONLY valid JSON matching {"answer": "...", "followUps": ["..."]}:`;
}

export function coachUserPrompt(input: {
  question: string;
  history: readonly { role: "user" | "coach"; text: string }[];
  persona: CoachAskRequest["persona"];
  context: unknown;
}): string {
  const history = input.history.length
    ? input.history.map((m) => `${m.role === "user" ? "User" : input.persona.name}: ${m.text}`).join("\n")
    : "(none)";
  const specialtyLine = input.persona.specialty ? ` Your focus with this user: ${input.persona.specialty}.` : "";
  const voiceDirectives = buildCoachVoiceDirectives(input.persona, input.context, input.question);
  return `Persona: You are ${input.persona.name}, the user's ${input.persona.title}.${specialtyLine}

Personalization & answering style for this user:
${voiceDirectives}

User context (JSON, the only source of truth about them):
${JSON.stringify(input.context)}

Conversation so far:
${history}

User's new question: "${input.question}"`;
}

/**
 * The in-app coach answering one question. Grounded in the context the app
 * sent (profile, targets, today's logs and plan); never a clinician.
 */
export function coachPrompt(input: {
  question: string;
  history: readonly { role: "user" | "coach"; text: string }[];
  persona: CoachAskRequest["persona"];
  context: unknown;
}): string {
  return `${coachSystemPrompt()}\n\n${coachUserPrompt(input)}`;
}
