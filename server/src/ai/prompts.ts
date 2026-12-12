import type { KitchenAppliance } from "../../../shared/domain";
import { ALLERGENS, isDefaultKitchen, type KitchenToken, type RecipeDiet } from "../plans/recipes/recipeKey";

/**
 * The photo prompt. The model identifies foods and estimates their weight,
 * nothing else: nutrients come from food composition tables. For Indian food
 * it picks from `catalog` (IFCT 2017 foods and INDB recipes, "id | name"
 * lines), so the food is the table's own entry, not a name to search for.
 *
 * `review` turns it into the second look: the first answer and what looked
 * wrong about it, to confirm or fix with the photo in view.
 */
export function photoPrompt(
  catalog: string,
  options: { review?: string; containers?: { name: string; ml: number }[] } = {}
): string {
  const { review, containers = [] } = options;
  return `You are a food identification expert for an Indian nutrition app. Look at this photo and identify the meal.

First decide if the photo shows food or drink at all. If it doesn't (a person, a pet, a screen, a room, a document), set "isFood" to false and leave everything else empty.

List every distinct food you can see, each on its own: a thali or combo is several items ("rajma" and "rice", not "rajma chawal").
For each food, estimate its weight in grams as served, from the plate, bowl and utensil sizes you can see. Where the list gives a piece weight ("1 idli = 25 g"), count the pieces and give "pieces" instead of grams.
For a food you can't count (dal, sabzi, rice, curd, a drink), also say how much it is in a household unit: "unit" (katori, bowl, ladle, cup, glass, tbsp, tsp) and "amount" (for example unit "katori", amount 0.75 for a katori three-quarters full; unit "ladle", amount 2 for two ladles of rice on a plate). A standard steel katori holds about 150 ml, a ladle about 75 ml.
Give "box" for each food: where it is in the photo, as [ymin, xmin, ymax, xmax], each from 0 to 1000 of the image's height and width.
In "references", list each thali, plate, quarter plate, katori, bowl or banana leaf you can see, with its "kind" and "box" the same way.
Give "preparation" for each food when you can tell: raw, boiled, steamed, fried, roasted, grilled, baked, or cooked.

Cooking fat, sauces and gravies carry much of a meal's calories and are easy to miss. List them as their own items with an estimated weight, even when you can't see them directly:
- oil, ghee or butter used to cook or finish the dish (a tadka, a shine on the roti, a fried item's absorbed oil). A home-style dal or sabzi usually has 5-10 g of oil per serving, a restaurant one 10-20 g, a deep-fried item absorbs 10-15% of its weight;
- a gravy or curry base separate from its main ingredient when the food list has both;
- chutneys, raita, dressings, mayonnaise, ketchup.
Don't list a fat separately when the chosen list entry is already the cooked dish with its fat (most INDB recipes, such as "Spinach paneer (Palak paneer)", include their oil), unless extra is clearly visible (a pool of ghee, butter on top).

If the food is in the INDIAN FOOD LIST below, give its "id" exactly as written and its name. Pick the entry closest to what you see (cooked dish, not raw ingredient). If no entry fits, leave "id" out and give a short common English name a nutrition database would know (for example "grilled chicken breast", "pasta with tomato sauce").
Do not estimate calories or nutrients.

For each item also give "confidence", between 0.0 and 1.0: how sure you are of that food and its amount. Give it low for a food that is hidden, blurry, ambiguous (two curries that look alike) or mixed into others.
${containers.length > 0 ? `
THE USER'S OWN CONTAINERS. They eat from these every day:
${containers.map((c) => `- "${c.name}" (${String(c.ml)} ml)`).join("\n")}
When a food is served in one of them, give "container" with its name exactly as written and "fill": how full it is, from 0.1 to 1.0 (heaped: up to 1.2). Still give your gram estimate too.
` : ""}${review ? `
${review}
` : ""}
Respond with ONLY a valid JSON object, no other text:
{
  "isFood": true,
  "name": "short name of the whole meal, e.g. Rajma Chawal",
  "items": [{ "id": "indb:ASC165", "name": "rajma curry", "grams": number, "unit": "katori", "amount": number, "preparation": "cooked", "confidence": number, "box": [ymin, xmin, ymax, xmax] }, { "id": "indb:ASC096", "name": "roti", "pieces": number, "confidence": number, "box": [ymin, xmin, ymax, xmax] }, { "name": "ghee", "grams": number, "confidence": number }],
  "references": [{ "kind": "thali", "box": [ymin, xmin, ymax, xmax] }],
  "alternatives": ["up to 3 other plausible names for the whole meal"],
  "confidence": number between 0.0 and 1.0
}

If there is no food in the photo, return {"isFood": false, "name": "", "items": [], "alternatives": [], "confidence": 0}.

INDIAN FOOD LIST (id | name):
${catalog}`;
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
  kosher: "KOSHER: no pork or shellfish; never cook meat with dairy. (STRICT)",
};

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
  const foods = input.foods.map((f, i) => `${i + 1}. ${f.name}: ${Math.round(f.grams)} g`).join("\n");
  const allergies = input.allergies.length
    ? `\n- STRICT ALLERGIES: completely exclude ${input.allergies.map((a) => a.replace("_", " ")).join(", ")} and anything made from them, including in tempering and garnish.`
    : "";

  return `You are a home cook from India writing a simple, reliable recipe for an Indian nutrition app.

Meal: ${input.name}${input.mealType ? ` (${input.mealType})` : ""}
The plan fixes these foods and the weight of each as eaten (cooked weight for cooked dishes), for ONE person:
${foods}

Rules:
- Explain how to make exactly these foods at these portions for one person. Do not add new dishes or sides. Foods eaten as they are (fruit, curd, milk, nuts) need no cooking: mention them in one short step or leave them out of the steps.
- Ingredients: list what to take out, as RAW amounts for this portion (for example cooked dal 200 g needs about 60 g raw dal; 2 rotis need about 60 g atta). Include oil or ghee, spices, salt and water. Keep oil or ghee to what the planned portion allows: 1 to 2 teaspoons for the whole meal unless a food is fried by nature.
- Each ingredient has:
  - "quantity": a number, and "unit": one of g, ml, tsp, tbsp, cup, piece, clove, inch, sprig, pinch. With no measurable amount, quantity null and unit "to taste".
  - "food": the number of the food above it goes into, or 0 when the whole meal shares it.
  - "allergens": which of ${ALLERGENS.join(", ")} it contains or usually contains (ghee, curd, paneer: dairy; atta, maida, sooji, hing compounded with wheat: gluten). Empty when none.
- Steps never repeat an amount: say "add the water", "add the dal", so the recipe stays right when the portions change. Put every amount in the ingredients.
- Use homestyle Indian methods. ${
    isDefaultKitchen(input.kitchen)
      ? "Assume an ordinary Indian home kitchen (gas stove, pressure cooker, mixer grinder, kadai, tawa)."
      : `The kitchen has ONLY: ${describeRecipeKitchen(input.kitchen)}. Use nothing else (for example no pressure cooker if it is not listed: cook dal in a covered pot, soaked first, and give the longer time). Where an appliance listed makes a step quicker or uses less oil (air fryer, microwave), prefer it.`
  }
- Steps: short, in order, one action each, with times and visual cues ("until the oil separates", "3 whistles"). At most 10 steps.
- Tips: up to 3 short, practical tips (make ahead, tiffin, a quicker way). Can be empty.
- ${RECIPE_DIET_RULES[input.diet]}${allergies}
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

/** Puts a cached English recipe's words into another language, item for item. */
export function recipeTranslationPrompt(
  recipe: { ingredients: { name: string; unit: string }[]; steps: string[]; tips: string[] },
  languageName: string
): string {
  return `Translate this recipe from an Indian nutrition app into ${languageName}.

Rules:
- Use the words an Indian home cook uses. Dish and ingredient names people say as they are (dal, atta, jeera, tadka, paneer) stay as they are, written in the target script.
- Translate each unit into the short form usual in that language. An empty unit stays empty.
- Keep numbers as digits.
- Keep every list the same length and in the same order: item N of the reply is item N translated.

Respond with ONLY a valid JSON object of the same shape, no other text:
${JSON.stringify(recipe)}`;
}

/** Synthesizes the week's core recipes into one parallelized 60–90 min Sunday prep timeline (ISS-085). */
export function batchPrepPrompt(input: {
  meals: { name: string; mealType?: string; days: number; foods: { name: string; grams: number }[] }[];
  diet: RecipeDiet;
  kitchen: readonly KitchenToken[];
  languageName: string;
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
- Write every string ("summary", step "windowLabel"/"title"/"detail"/"station", and "storageTips") in ${input.languageName}.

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

/** Formats a motivating 2–3 sentence explanation strictly grounded in deterministic check-in JSON (ISS-077). */
export function checkInNarrativePrompt(summary: unknown, language: "en" | "hi" = "en"): string {
  const langLabel = language === "hi" ? "Hindi (Devanagari script)" : "English";
  return `You are Ripe's adaptive nutrition coach explaining a weekly check-in to a user in India.

Weekly check-in JSON (exact source of truth):
${JSON.stringify(summary)}

Rules:
- Write 2 to 3 concise, encouraging sentences in ${langLabel}.
- Use ONLY the numbers from the JSON above. Never invent, round differently, or modify any calorie, macro, or weight number.
- If "status" is "insufficient_data", encourage consistent weigh-ins and complete meal logs while targets hold steady.
- If "at_calorie_floor" is true, briefly mention a diet break or extra daily steps (e.g. +2,000 steps) instead of cutting calories further.

Respond with ONLY valid JSON matching {"narrative": "..."}:`;
}

/** Parses unstructured meal/kitchen preferences into deterministic solver constraints (ISS-081). */
export function planConstraintsPrompt(note: string, isIndianRegion = true): string {
  return `Extract structured meal-plan constraints from the user's free-text note (${isIndianRegion ? "India" : "global"} nutrition app).

User note: "${note}"

Allowed kitchen appliance tokens: gas_stove, induction, pressure_cooker, mixer_grinder, air_fryer, microwave, kettle, fridge.
Weekdays: 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday.

Rules:
- "avoidFoods": lowercase single-food keywords to exclude (e.g. "onion", "garlic", "paneer", "soya"). Empty if none.
- "meatFreeWeekdays": optional weekday numbers (0-6) where the user skips meat/eggs (e.g. Tuesdays -> [2]).
- "kitchenAppliances": optional list ONLY if the user explicitly limits their kitchen equipment (e.g. "only have a kettle" -> ["kettle"]).
- "summary": one crisp 1-sentence confirmation of what changed.

Respond with ONLY valid JSON matching {"avoidFoods": [...], "meatFreeWeekdays": [...], "kitchenAppliances": [...], "summary": "..."}:`;
}

/** Generates a structured craving recipe constrained by diet, allergies, kitchen & budget (ISS-083). */
export function cravingRecipePrompt(input: {
  prompt: string;
  targetCalories?: number;
  maxBudgetInr?: number;
  diet: RecipeDiet;
  kitchen: readonly KitchenToken[];
  allergies: readonly string[];
}): string {
  const allergyLine = input.allergies.length
    ? `\n- STRICT ALLERGIES: completely exclude ${input.allergies.map((a) => a.replace("_", " ")).join(", ")}.`
    : "";
  const budgetLine = input.maxBudgetInr ? `\n- Budget ceiling: under ₹${Math.round(input.maxBudgetInr)} per serving using local Indian groceries.` : "";
  const calLine = input.targetCalories ? `\n- Aim for ~${Math.round(input.targetCalories)} kcal per serving.` : "";
  return `You are an Indian culinary nutritionist generating ONE reliable home-cooked recipe matching a user craving.

Craving: "${input.prompt}"
Diet: ${RECIPE_DIET_RULES[input.diet]}
Kitchen: ${describeRecipeKitchen(input.kitchen)}${calLine}${budgetLine}${allergyLine}

Rules:
- Use authentic, accessible Indian ingredient names ("paneer", "toor dal", "tofu", "besan", "jeera") with raw "quantity", "unit", estimated gram weight "gramsEstimate", "scalingType" ("linear" | "discrete" | "sublinear"), optional "householdUnit" (e.g. "1 katori", "1 tbsp"), and "allergens" from ${ALLERGENS.join(", ")}.
- Mark oils, ghee, salt, and spices as "sublinear"; whole pieces/eggs/rotis as "discrete"; base proteins/grains/veg as "linear".
- Include concise step-by-step instructions (no quantities in step prose) and "batchPrepNotes" ({storeSeparately, fridgeLifeDays, reheatMethod}).

Respond with ONLY valid JSON.`;
}

/** Extracts a structured, scaled-to-target recipe from YouTube/Reels/Blog text or transcript (ISS-083). */
export function importRecipeTextPrompt(input: {
  rawText: string;
  sourceUrl?: string;
  targetCalories?: number;
  diet: RecipeDiet;
  allergies: readonly string[];
}): string {
  const allergyLine = input.allergies.length
    ? `\n- Check and exclude/flag allergens: ${input.allergies.map((a) => a.replace("_", " ")).join(", ")}.`
    : "";
  return `Extract and normalize this recipe text/transcript into a 1-serving structured Indian nutrition recipe.
${input.sourceUrl ? `Source URL: ${input.sourceUrl}` : ""}
Diet constraint: ${RECIPE_DIET_RULES[input.diet]}${input.targetCalories ? `\nTarget calories: ~${Math.round(input.targetCalories)} kcal.` : ""}${allergyLine}

Source text / transcript:
${input.rawText.slice(0, 4000)}

Rules:
- Parse ingredients with "name", "quantity", "unit", "gramsEstimate", "scalingType" ("linear" | "discrete" | "sublinear"), optional "householdUnit", and "allergens" from ${ALLERGENS.join(", ")}.
- Keep clear actionable steps and "batchPrepNotes".

Respond with ONLY valid JSON.`;
}

/** Tier-3 LLM text fallback decomposing composite dishes into base ingredients & grams (ISS-086). */
export function textDecomposePrompt(description: string): string {
  return `Break down this composite meal description into individual base ingredients or standard dishes with realistic gram weights for one serving (India-first household portions when Indian food is named).

Meal description: "${description}"

Rules:
- Output individual foods (e.g. "paneer": 100g, "whole wheat roti": 70g, "tomato curry base": 80g), NOT composite recipes.
- Return ONLY JSON matching {"mealName": "...", "items": [{"name": "...", "grams": number}]}.`;
}

/** Layer 4 bi-weekly seasonal Indian recipe drop generator prompt (ISS-096). */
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

/** Parses natural-language workout constraints & generates concise form cues (ISS-098). */
export function workoutConstraintsPrompt(
  note: string,
  currentExercise?: string,
  language: "en" | "hi" = "en",
): string {
  const langLabel = language === "hi" ? "Hindi (Devanagari script)" : "English";
  return `Extract structured workout constraints and concise form cues from the user's note.

User note: "${note}"${currentExercise ? `\nCurrent exercise: "${currentExercise}"` : ""}

Allowed injury tokens: knee_pain, lower_back_injury, shoulder_impingement, wrist_elbow_pain.

Rules:
- "injuries": array of matching injury tokens from the allowed list (empty if none).
- "sessionMinutes": optional integer 20-120 ONLY if the user states a time limit (e.g. "35 mins" -> 35).
- "swapExercise": optional safer substitute exercise name if an exercise is aggravated.
- "formCues": 1-2 short, actionable biomechanical cues in ${langLabel}.
- "summary": one crisp 1-sentence confirmation in ${langLabel}.

Respond with ONLY valid JSON matching {"injuries": [...], "sessionMinutes": ..., "swapExercise": "...", "formCues": [...], "summary": "..."}:`;
}

/** Extracts a structured workout log from messy post-workout or in-gym voice speech. */
export function voiceWorkoutParsePrompt(input: {
  transcript: string;
  alternatives?: string[];
  preferredUnit: "kg" | "lbs";
  workoutDate: string;
  recentExercises: { name: string; last_weight_kg?: number; last_reps?: number }[];
  exerciseAliases: Record<string, string>;
  canonicalNames: string[];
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

  return `You are a strength-training coach and structured workout parser.
Convert the lifter's messy voice brain-dump transcript into a clean, strict JSON workout log.

Transcript:
"${input.transcript}"
${altLines}
Context:
- workout_date: ${input.workoutDate}
- preferred_unit: ${input.preferredUnit}
- User's recent exercises (use to resolve "same weight as last week" or exercise name ambiguity):
${recentLines}
- User's saved exercise aliases:
${aliasLines}
- Canonical exercise library names (prefer matching these exact names when applicable):
${input.canonicalNames.join(", ")}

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
