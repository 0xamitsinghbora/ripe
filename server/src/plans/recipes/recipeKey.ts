/**
 * What a plan meal's recipe is cached under. The key holds only what changes
 * how the dish is cooked, so one recipe serves as many people as it can:
 *
 * - the foods, by name only: portions are scaled on serving (./scaleRecipe.ts),
 *   so a 1,600 and a 2,600 kcal plan share the recipe for the same meal;
 * - a diet group, not the diet: a vegetarian and a non-vegetarian eating the
 *   same dal get the same dal;
 * - the kitchen, cut down to the appliances that change a homestyle method;
 * - no language: recipes are written in English and translated, and each
 *   translation is cached on its own;
 * - no allergies: a recipe is checked against them on serving, and a separate
 *   allergy-safe recipe is written only when it contains one.
 */
import { DEFAULT_KITCHEN_APPLIANCES, type KitchenAppliance } from "../../../../shared/domain";

/** Bump when the prompt or the stored recipe's shape changes: entries under the old version are left behind. */
export const RECIPE_VERSION = 2;

export const RECIPE_LANGUAGES: Record<string, string> = {
  en: "English",
  hi: "Hindi (Devanagari script)",
  es: "Spanish",
  fr: "French",
  de: "German",
  pt: "Portuguese",
  ja: "Japanese",
  ar: "Arabic",
  fa: "Persian",
  he: "Hebrew",
};

/** The app's language code as a recipe language; anything unsupported reads English. */
export function recipeLanguage(code: string): string {
  const base = code.toLowerCase().split(/[-_]/)[0] ?? "en";
  return RECIPE_LANGUAGES[base] ? base : "en";
}

/**
 * Diets as far as a recipe is concerned. The plan already chose foods that fit
 * the diet; what's left is what the cook adds. "std" adds no meat, fish or
 * egg beyond the planned foods, which suits vegetarian, eggetarian, halal,
 * no-beef, pescatarian and no-restriction plans alike.
 */
export type RecipeDiet = "std" | "vegan" | "jain" | "kosher";

export function recipeDiet(dietaryPreference: string | undefined): RecipeDiet {
  return dietaryPreference === "vegan" || dietaryPreference === "jain" || dietaryPreference === "kosher"
    ? dietaryPreference
    : "std";
}

/** A kitchen as far as a recipe is concerned: "stove" is a gas stove or an induction cooktop. */
export type KitchenToken = "stove" | Exclude<KitchenAppliance, "gas_stove" | "induction" | "fridge">;

/** With a stove, the appliances that change how an Indian home dish is made. */
const WITH_STOVE: KitchenToken[] = ["pressure_cooker", "mixer_grinder", "oven", "air_fryer"];
/** Without one, everything that heats or grinds counts. */
const WITHOUT_STOVE: KitchenToken[] = [
  "pressure_cooker",
  "mixer_grinder",
  "microwave",
  "oven",
  "air_fryer",
  "rice_cooker",
  "sandwich_maker",
  "kettle",
];

/** The kitchen's recipe-relevant appliances, in a fixed order. Unset means an ordinary Indian home kitchen. */
export function recipeKitchen(appliances?: readonly KitchenAppliance[]): KitchenToken[] {
  const have = new Set<string>(appliances?.length ? appliances : DEFAULT_KITCHEN_APPLIANCES);
  const stove = have.has("gas_stove") || have.has("induction");
  const relevant = (stove ? WITH_STOVE : WITHOUT_STOVE).filter((a) => have.has(a));
  return stove ? ["stove", ...relevant] : relevant;
}

/** Stove, pressure cooker and mixer grinder: what most Indian homes have. */
export const DEFAULT_RECIPE_KITCHEN: readonly KitchenToken[] = recipeKitchen();

export function isDefaultKitchen(kitchen: readonly KitchenToken[]): boolean {
  return kitchen.join(",") === DEFAULT_RECIPE_KITCHEN.join(",");
}

/** A planned food: name lowercased and trimmed, grams as eaten. */
export type RecipeFood = { name: string; grams: number };

/** The meal's foods by name, the same food listed twice merged, sorted by name. */
export function recipeFoods(foods: readonly { name: string; grams: number }[]): RecipeFood[] {
  const grams = new Map<string, number>();
  for (const food of foods) {
    const name = food.name.trim().toLowerCase().replace(/\s+/g, " ");
    if (name) grams.set(name, (grams.get(name) ?? 0) + Math.max(0, food.grams));
  }
  return [...grams]
    .map(([name, g]) => ({ name, grams: Math.round(g) }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** Allergens the recipe model tags each ingredient with. */
export const ALLERGENS = [
  "dairy",
  "gluten",
  "peanut",
  "tree_nut",
  "egg",
  "soy",
  "sesame",
  "mustard",
  "fish",
  "shellfish",
  "coconut",
] as const;
export type Allergen = (typeof ALLERGENS)[number];

/** What people write (the app's options, and common free text) as allergens. */
const ALLERGY_ALIASES: Record<string, Allergen[]> = {
  lactose: ["dairy"],
  dairy: ["dairy"],
  milk: ["dairy"],
  gluten: ["gluten"],
  wheat: ["gluten"],
  nuts: ["peanut", "tree_nut"],
  nut: ["peanut", "tree_nut"],
  peanut: ["peanut"],
  peanuts: ["peanut"],
  groundnut: ["peanut"],
  groundnuts: ["peanut"],
  "tree nut": ["tree_nut"],
  "tree nuts": ["tree_nut"],
  tree_nut: ["tree_nut"],
  cashew: ["tree_nut"],
  cashews: ["tree_nut"],
  almond: ["tree_nut"],
  almonds: ["tree_nut"],
  egg: ["egg"],
  eggs: ["egg"],
  soy: ["soy"],
  soya: ["soy"],
  soybean: ["soy"],
  sesame: ["sesame"],
  mustard: ["mustard"],
  fish: ["fish"],
  shellfish: ["shellfish"],
  prawn: ["shellfish"],
  prawns: ["shellfish"],
  shrimp: ["shellfish"],
  seafood: ["fish", "shellfish"],
  coconut: ["coconut"],
};

/**
 * The user's allergies as known allergens, plus anything else they wrote as a
 * lowercase term ("mushroom"), sorted and without duplicates.
 */
export function recipeAllergies(allergies: readonly string[]): string[] {
  const terms = new Set<string>();
  for (const raw of allergies) {
    const term = raw.trim().toLowerCase().replace(/\s+/g, " ");
    if (!term || term === "none") continue;
    for (const allergen of ALLERGY_ALIASES[term] ?? [term]) terms.add(allergen);
  }
  return [...terms].sort();
}

export function isAllergen(term: string): term is Allergen {
  return (ALLERGENS as readonly string[]).includes(term);
}

/** The recipe anyone eating these foods with this diet and kitchen can follow. */
export function baseRecipeKey(diet: RecipeDiet, kitchen: readonly KitchenToken[], foods: readonly RecipeFood[]): string {
  return `recipe:v${RECIPE_VERSION}:${diet}:${kitchen.join(",") || "none"}:${foods.map((f) => f.name).join("|")}`;
}

/** The same meal written to leave out these allergies. */
export function allergyRecipeKey(baseKey: string, allergies: readonly string[]): string {
  return `${baseKey}:allergy=${allergies.join(",")}`;
}

/** A recipe's words in another language. */
export function translationKey(recipeKey: string, language: string): string {
  return `${recipeKey}:lang=${language}`;
}
