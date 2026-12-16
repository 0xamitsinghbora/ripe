import type { ProfileData } from "../domain";

/**
 * Finds what in a packaged food's ingredient list clashes with a diet or an
 * allergy. Word lists, not a model: the same list always gives the same answer,
 * and a miss is a missing word, easy to add.
 */

export type DietaryPreference = NonNullable<ProfileData["dietaryPreference"]>;

/** A group of ingredient words, each a regex source matched as a whole word. */
type WordGroup = readonly string[];

const MEAT: WordGroup = [
  "chicken", "mutton", "lamb", "beef", "pork", "bacon", "ham", "meat", "fish", "tuna", "salmon", "sardines?",
  "anchov(y|ies)", "prawns?", "shrimps?", "crabs?", "lobsters?", "gelatine?", "lard", "tallow", "collagen",
];
const EGG: WordGroup = ["eggs?", "egg (white|yolk)s?", "albumen", "egg powder"];
/** Plant "milks" and "butters" are not dairy. */
const PLANT_PREFIX = "(?<!(coconut|cocoa|peanut|almond|soy|soya|oat|cashew|shea|nut|rice|groundnut) )";
const DAIRY: WordGroup = [
  `${PLANT_PREFIX}milk`, "buttermilk", "chaas", "milk solids", "milk powder", "whey", "casein(ate)?", "lactose",
  `${PLANT_PREFIX}butter`, "ghee", "cheese", `${PLANT_PREFIX}cream`, "curd", "yog(h)?urt", "paneer", "khoya", "dahi",
];
const HONEY: WordGroup = ["honey"];
/** Roots and bulbs Jain food leaves out. */
const JAIN_ROOTS: WordGroup = [
  "onions?", "garlic", "potato(es)?", "carrots?", "beetroot", "radish", "ginger", "yam", "sweet potato(es)?",
];
const GLUTEN: WordGroup = [
  "wheat", "maida", "atta", "barley", "rye", "semolina", "suji", "sooji", "rava", "malt", "gluten", "spelt",
];
const NUTS: WordGroup = [
  "peanuts?", "groundnuts?", "almonds?", "cashews?", "walnuts?", "pistachios?", "hazelnuts?", "pecans?",
  "badam", "kaju", "akhrot", "tree nuts?", "nuts",
];
const SEAFOOD: WordGroup = ["prawns?", "shrimps?", "crabs?", "lobsters?", "shellfish", "crustaceans?", "fish", "squid"];
const SOY: WordGroup = ["soy", "soya", "soybeans?", "soyabeans?", "tofu"];

const DIET_GROUPS: Record<DietaryPreference, WordGroup[]> = {
  none: [],
  vegetarian: [MEAT, EGG],
  eggetarian: [MEAT],
  vegan: [MEAT, EGG, DAIRY, HONEY],
  jain: [MEAT, EGG, HONEY, JAIN_ROOTS],
};

/** The allergy values the app stores (see the plan options), to their ingredient words. */
const ALLERGY_GROUPS: Record<string, WordGroup> = {
  lactose: DAIRY,
  gluten: GLUTEN,
  nuts: NUTS,
  shellfish: SEAFOOD,
  eggs: EGG,
  soy: SOY,
};

export type IngredientConflicts = {
  /** Ingredients the diet leaves out, as printed. */
  diet: string[];
  /** Per allergy, the ingredients that carry it. */
  allergies: { allergy: string; found: string[] }[];
  /** Allergies named only in a "may contain" warning. */
  traces: string[];
};

function wordRegex(word: string): RegExp {
  return new RegExp(`(?<![a-z])(${word})(?![a-z])`, "gi");
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Every distinct ingredient word from the groups found in the text, lowercase. */
function findWords(text: string, groups: readonly WordGroup[]): string[] {
  const found = new Set<string>();
  for (const group of groups) {
    for (const word of group) {
      for (const match of text.matchAll(wordRegex(word))) found.add(match[0].toLowerCase());
    }
  }
  // "milk solids" says it; "milk" inside it adds nothing.
  return [...found].filter((word) => ![...found].some((other) => other !== word && other.includes(word)));
}

/**
 * Splits off the "may contain …" warning: an allergen named only there is a
 * caution, not an ingredient.
 */
function splitTraces(text: string): { main: string; traces: string } {
  const at = text.search(/may\s+contain/i);
  if (at < 0) return { main: text, traces: "" };
  const rest = text.slice(at);
  const end = rest.search(/[.;]/);
  const traces = end < 0 ? rest : rest.slice(0, end);
  return { main: text.slice(0, at) + (end < 0 ? "" : rest.slice(end)), traces };
}

/**
 * The ingredients that clash with the diet and allergies. Allergies the app
 * has no word list for (typed by the user) are matched as written.
 */
export function ingredientConflicts(
  ingredientsText: string,
  diet: DietaryPreference | undefined,
  allergies: readonly string[]
): IngredientConflicts {
  const { main, traces } = splitTraces(ingredientsText);
  const dietWords = findWords(main, DIET_GROUPS[diet ?? "none"]);
  const allergyHits: IngredientConflicts["allergies"] = [];
  const traceHits: string[] = [];
  for (const allergy of allergies) {
    const key = allergy.trim().toLowerCase();
    if (!key || key === "none") continue;
    const group = ALLERGY_GROUPS[key] ?? [escapeRegex(key)];
    const found = findWords(main, [group]);
    if (found.length > 0) allergyHits.push({ allergy: key, found });
    else if (findWords(traces, [group]).length > 0) traceHits.push(key);
  }
  return { diet: dietWords, allergies: allergyHits, traces: traceHits };
}

/** True when a diet or an allergy needs the ingredient list to be checked. */
export function needsIngredientCheck(diet: DietaryPreference | undefined, allergies: readonly string[]): boolean {
  return (diet !== undefined && diet !== "none") || allergies.some((a) => a.trim() && a !== "none");
}

/** How an allergy reads in a sentence. */
export function allergyLabel(allergy: string): string {
  const labels: Record<string, string> = {
    lactose: "dairy",
    gluten: "gluten",
    nuts: "nuts",
    shellfish: "seafood",
    eggs: "egg",
    soy: "soy",
  };
  return labels[allergy] ?? allergy;
}
