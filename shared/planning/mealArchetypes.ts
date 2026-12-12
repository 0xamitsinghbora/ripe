/**
 * Meal archetypes: the shapes a meal can take (which food roles it fills)
 * and how it is named. Names come only from the foods chosen for a meal, so
 * a meal's name never mentions a food it doesn't contain.
 * See .scratch/deterministic-plans/spec.md §D2 step 2.
 */
import type { DietaryPreference, FoodCategory, MealTime } from "../plans/regionalDatabases";

export const CUISINES = ["east_asian", "mediterranean", "latin_american", "middle_eastern", "indian", "global"] as const;
export type ResolvedCulinary = (typeof CUISINES)[number];

export type MealType = MealTime;

export type FoodRole =
  | "main_protein"
  | "second_protein"
  | "carb_base"
  | "veg_side"
  | "fruit"
  | "fat_add"
  | "fermented_side"
  | "drink"
  /** A protein taken along to a mess, canteen or tiffin meal (ISS-072); never in an archetype. */
  | "carry";

export type RoleSpec = {
  role: FoodRole;
  /** Categories that can fill the role, most preferred first. */
  categories: FoodCategory[];
  /** Dropped when no food fits, or when the portion solver leaves it near zero. */
  optional?: boolean;
  /** Breakfast proteins: no meat, and no fish outside cuisines that eat it then. */
  exclude?: "meat" | "meat_fish";
  /** Snack fats: nuts, seeds and fruit fats, not cooking oil. */
  noOil?: boolean;
  /** Grams of protein per 100 g a food needs to fill the role (keeps buttermilk off the dinner plate). */
  minProtein?: number;
  /** Beans, lentils and dal (more carbs than protein), not tofu or tempeh: the side legume. */
  starchy?: boolean;
  /** Only foods with live cultures, and only while the day has none yet: one fermented food a day. */
  probiotic?: boolean;
};

export type MealArchetype = {
  id: string;
  cuisine: ResolvedCulinary;
  mealType: MealType;
  /** Filled in order; each role appears at most once. */
  roles: RoleSpec[];
  /** "{main_protein} with {carb_base}". May only name required roles. */
  nameTemplate: string;
  /** Diets the archetype suits; undefined means any. */
  diets?: DietaryPreference[];
};

/** Layer 1 Flavor-First rotating modifiers applied over shared protein/carb bases (ISS-082). */
export type FlavorFirstVariant = {
  flavorMaker: string;
  crunchTopper: string;
  /** Short flavor note appended when plating or naming repeated base meals. */
  finishNote: string;
};

const FLAVOR_MAKERS: Record<ResolvedCulinary, readonly string[]> = {
  indian: [
    "mint-coriander chutney & chaat masala",
    "jeera-hing tadka & roasted garlic",
    "karuveppilai-mustard tempering & lemon",
    "achari pickle spice & kasuri methi",
    "coconut-chilli podi & lime",
    "roasted cumin curd drizzle & black salt",
  ],
  east_asian: ["chili-garlic soy drizzle", "ginger-scallion oil", "sesame-miso glaze", "yuzu-ponzu splash"],
  mediterranean: ["lemon-oregano olive drizzle", "garlic-tahini swirl", "sumac-parsley dressing"],
  latin_american: ["lime-cilantro dressing", "smoky chipotle-cumin rub", "pickled onion & oregano"],
  middle_eastern: ["za'atar-lemon olive oil", "garlic-tahini sauce", "sumac & pomegranate molasses"],
  global: ["garlic-herb vinaigrette", "smoked paprika & lemon", "mustard-peppercorn glaze"],
};

const CRUNCH_TOPPERS: Record<ResolvedCulinary, readonly string[]> = {
  indian: [
    "roasted peanuts",
    "dry-roasted chana dal",
    "toasted sesame & pumpkin seeds",
    "kachumber cucumber-onion crunch",
    "roasted makhana crumble",
  ],
  east_asian: ["toasted sesame seeds", "crisp cucumber ribbons", "crushed roasted peanuts"],
  mediterranean: ["toasted pine nuts & walnuts", "crisp radish & cucumber", "toasted seeds"],
  latin_american: ["toasted pepitas", "crisp shredded cabbage", "crushed tortilla crisps"],
  middle_eastern: ["toasted almonds", "crisp cucumber-mint", "toasted sesame seeds"],
  global: ["toasted walnuts", "crisp celery & bell pepper", "roasted seeds"],
};

export type FlavorFirstFilter = {
  allergies?: readonly string[];
  avoid?: readonly string[];
  diet?: string;
  vrat?: boolean;
};

const MODIFIER_BLOCKERS: { when: (f: FlavorFirstFilter) => boolean; pattern: RegExp }[] = [
  { when: (f) => f.allergies?.some((a) => /peanut/i.test(a)) ?? false, pattern: /\bpeanuts?\b/i },
  {
    when: (f) => f.allergies?.some((a) => /tree.?nut|nut|almond|walnut|pine/i.test(a)) ?? false,
    pattern: /\b(almonds?|walnuts?|pine\s*nuts?)\b/i,
  },
  { when: (f) => f.allergies?.some((a) => /sesame/i.test(a)) ?? false, pattern: /\bsesame\b/i },
  {
    when: (f) => f.diet === "vegan" || (f.allergies?.some((a) => /dairy|milk|lactose/i.test(a)) ?? false),
    pattern: /\b(curd|dahi|yogurt)\b/i,
  },
  { when: (f) => f.allergies?.some((a) => /soy/i.test(a)) ?? false, pattern: /\b(soy|miso)\b/i },
  { when: (f) => f.allergies?.some((a) => /mustard/i.test(a)) ?? false, pattern: /\bmustard\b/i },
  { when: (f) => f.allergies?.some((a) => /coconut/i.test(a)) ?? false, pattern: /\bcoconut\b/i },
  {
    when: (f) => f.diet === "jain" || f.vrat === true,
    pattern: /\b(garlic|onion|hing|chana|tortilla)\b/i,
  },
];

function isModifierSafe(text: string, filters?: FlavorFirstFilter): boolean {
  if (!filters) return true;
  const lower = text.toLowerCase();
  if (MODIFIER_BLOCKERS.some((b) => b.when(filters) && b.pattern.test(lower))) return false;
  if (filters.avoid?.some((term) => term.length >= 2 && lower.includes(term.toLowerCase()))) return false;
  return true;
}

/**
 * Picks a deterministic Flavor Maker + Crunch pair for a shared archetype base so
 * repeated protein/carb pairings stay distinct across the week (ISS-082, ISS-094).
 */
export function rotateFlavorFirstVariant(
  archetypeId: string,
  cuisine: ResolvedCulinary,
  seed = 0,
  filters?: FlavorFirstFilter,
): FlavorFirstVariant {
  let hash = Math.abs(Math.trunc(seed));
  for (let i = 0; i < archetypeId.length; i++) {
    hash = (hash * 31 + archetypeId.charCodeAt(i)) >>> 0;
  }
  const safeFlavors = FLAVOR_MAKERS[cuisine].filter((item) => isModifierSafe(item, filters));
  const safeCrunches = CRUNCH_TOPPERS[cuisine].filter((item) => isModifierSafe(item, filters));
  const flavors = safeFlavors.length > 0 ? safeFlavors : ["fresh lemon & black pepper"];
  const crunches = safeCrunches.length > 0 ? safeCrunches : ["crisp cucumber"];
  const flavorMaker = flavors[hash % flavors.length];
  const crunchTopper = crunches[(hash + 1) % crunches.length];
  return {
    flavorMaker,
    crunchTopper,
    finishNote: `${flavorMaker} + ${crunchTopper}`,
  };
}

/** Meal slots and their share of the day's calories, in plan order. */
export const DAY_SLOTS: Record<2 | 3 | 4 | 5, { mealType: MealType; calorieRatio: number }[]> = {
  // Ramzan: Sehri before dawn (breakfast foods: slow carbs, curd, milk) and
  // Iftar after sunset, the bigger meal (ISS-032).
  2: [
    { mealType: "breakfast", calorieRatio: 0.42 },
    { mealType: "dinner", calorieRatio: 0.58 },
  ],
  3: [
    { mealType: "breakfast", calorieRatio: 0.3 },
    { mealType: "lunch", calorieRatio: 0.38 },
    { mealType: "dinner", calorieRatio: 0.32 },
  ],
  4: [
    { mealType: "breakfast", calorieRatio: 0.28 },
    { mealType: "lunch", calorieRatio: 0.34 },
    { mealType: "dinner", calorieRatio: 0.28 },
    { mealType: "snack", calorieRatio: 0.1 },
  ],
  // In eating order: mid-morning and evening (chai-time) snacks around lunch.
  5: [
    { mealType: "breakfast", calorieRatio: 0.24 },
    { mealType: "snack", calorieRatio: 0.09 },
    { mealType: "lunch", calorieRatio: 0.3 },
    { mealType: "snack", calorieRatio: 0.11 },
    { mealType: "dinner", calorieRatio: 0.26 },
  ],
};

/**
 * Four meals in India: the snack is evening chai, between lunch and dinner,
 * so it is listed there.
 */
const INDIAN_FOUR: { mealType: MealType; calorieRatio: number }[] = [
  { mealType: "breakfast", calorieRatio: 0.28 },
  { mealType: "lunch", calorieRatio: 0.34 },
  { mealType: "snack", calorieRatio: 0.1 },
  { mealType: "dinner", calorieRatio: 0.28 },
];

/** 3-slot Ramzan schedule: Sehri pre-dawn, Iftar sunset meal, and Post-Taraweeh recovery snack (ISS-092). */
export const RAMZAN_THREE: { mealType: MealType; calorieRatio: number }[] = [
  { mealType: "breakfast", calorieRatio: 0.36 },
  { mealType: "dinner", calorieRatio: 0.46 },
  { mealType: "snack", calorieRatio: 0.18 },
];

/** The day's meal slots, in eating order, for a cuisine, meal count, and Ramzan schedule. */
export function daySlots(cuisine: string, mealsPerDay: 2 | 3 | 4 | 5, ramzanMode = false) {
  if (ramzanMode && mealsPerDay === 3) return RAMZAN_THREE;
  return cuisine === "indian" && mealsPerDay === 4 ? INDIAN_FOUR : DAY_SLOTS[mealsPerDay];
}

// --- Role building blocks ------------------------------------------------------

const MEAT_FIRST: FoodCategory[] = ["protein", "dairy", "plant_protein"];
const DAIRY_FIRST: FoodCategory[] = ["dairy", "protein", "plant_protein"];
const PLANT_FIRST: FoodCategory[] = ["plant_protein", "dairy", "protein"];

const main = (categories: FoodCategory[], extra: Partial<RoleSpec> = {}): RoleSpec => ({
  role: "main_protein",
  categories,
  ...extra,
});
const breakfastMain = (categories: FoodCategory[]): RoleSpec => main(categories, { exclude: "meat_fish" });
/** The centre of a lunch or dinner: a real protein food, not a drink or a soup. */
const plateMain = (categories: FoodCategory[]): RoleSpec => main(categories, { minProtein: 6 });
const legume = (optional: boolean): RoleSpec => ({ role: "second_protein", categories: ["plant_protein"], optional, starchy: true });
const carb: RoleSpec = { role: "carb_base", categories: ["grain"] };
const veg = (optional: boolean): RoleSpec => ({ role: "veg_side", categories: ["veg"], optional });
const fruit = (optional: boolean): RoleSpec => ({ role: "fruit", categories: ["fruit"], optional });
const fat: RoleSpec = { role: "fat_add", categories: ["fat"], optional: true };
/** Dahi with a thali, kimchi with rice, curtido with beans: unnamed, and only on a day without one. */
const fermented: RoleSpec = { role: "fermented_side", categories: ["veg", "dairy"], optional: true, probiotic: true };
const snackFat: RoleSpec = { role: "fat_add", categories: ["fat"], noOil: true };
/** A cup of chai or filter coffee: only at a snack, an hour from meals (ICMR-NIN: tea and coffee cut iron absorption). */
const drink: RoleSpec = { role: "drink", categories: ["beverage"] };

type Names = Partial<Record<ResolvedCulinary, string>>;
type Shape = { key: string; mealType: MealType; roles: RoleSpec[]; names: Names };

/** Every cuisine with the same name template. */
const all = (template: string): Names => Object.fromEntries(CUISINES.map((c) => [c, template]));

// --- Shapes ----------------------------------------------------------------------

const SHAPES: Shape[] = [
  // Breakfast
  {
    key: "bf-plate",
    mealType: "breakfast",
    roles: [breakfastMain(MEAT_FIRST), carb, fruit(true), fat],
    names: {
      indian: "{main_protein} & {carb_base}",
      east_asian: "{carb_base} with {main_protein}",
      mediterranean: "{main_protein} & {carb_base} Breakfast",
      latin_american: "{main_protein} with {carb_base}",
      middle_eastern: "{main_protein} with {carb_base}",
      global: "{main_protein} & {carb_base}",
    },
  },
  {
    key: "bf-bowl",
    mealType: "breakfast",
    roles: [breakfastMain(DAIRY_FIRST), fruit(false), carb, fat],
    names: {
      indian: "{carb_base}, {main_protein} & {fruit}",
      east_asian: "{main_protein}, {carb_base} & {fruit}",
      mediterranean: "{main_protein} with {fruit} & {carb_base}",
      latin_american: "{main_protein}, {carb_base} & {fruit}",
      middle_eastern: "{main_protein} with {fruit} & {carb_base}",
      global: "{main_protein} with {fruit} & {carb_base}",
    },
  },
  {
    key: "bf-savory",
    mealType: "breakfast",
    roles: [carb, breakfastMain(PLANT_FIRST), veg(true), fruit(true)],
    names: {
      indian: "{carb_base} with {main_protein}",
      east_asian: "{main_protein} & {carb_base} Breakfast Set",
      mediterranean: "{main_protein} & {carb_base}",
      latin_american: "{carb_base} with {main_protein}",
      middle_eastern: "{main_protein} with {carb_base}",
      global: "{main_protein} & {carb_base}",
    },
  },

  // Lunch
  {
    key: "lunch-plate",
    mealType: "lunch",
    roles: [plateMain(MEAT_FIRST), carb, veg(false), fat, fermented],
    names: {
      indian: "{main_protein} with {carb_base} & {veg_side}",
      east_asian: "{main_protein} Bento with {carb_base}",
      mediterranean: "{main_protein} Plate with {carb_base} & {veg_side}",
      latin_american: "{main_protein} with {carb_base} & {veg_side}",
      middle_eastern: "{main_protein} Plate with {carb_base}",
      global: "{main_protein} Bowl with {carb_base}",
    },
  },
  {
    key: "lunch-duo",
    mealType: "lunch",
    roles: [plateMain(MEAT_FIRST), legume(false), carb, veg(true), fat, fermented],
    names: {
      indian: "{main_protein} Thali with {second_protein} & {carb_base}",
      east_asian: "{main_protein} & {second_protein} with {carb_base}",
      mediterranean: "{main_protein} Mezze with {second_protein} & {carb_base}",
      latin_american: "{main_protein} with {second_protein} & {carb_base}",
      middle_eastern: "{main_protein} Mezze with {second_protein} & {carb_base}",
      global: "{main_protein} & {second_protein} with {carb_base}",
    },
  },
  {
    key: "lunch-legume",
    mealType: "lunch",
    roles: [plateMain(PLANT_FIRST), carb, veg(false), fat, fermented],
    names: {
      indian: "{main_protein} & {carb_base} Thali",
      east_asian: "{main_protein} with {carb_base} & {veg_side}",
      mediterranean: "{main_protein} with {carb_base} & {veg_side}",
      latin_american: "{main_protein} Bowl with {carb_base}",
      middle_eastern: "{main_protein} with {carb_base} & {veg_side}",
      global: "{main_protein} Bowl with {carb_base} & {veg_side}",
    },
  },

  // Dinner
  {
    key: "dinner-plate",
    mealType: "dinner",
    roles: [plateMain(MEAT_FIRST), carb, veg(false), fat, fermented],
    names: {
      indian: "{main_protein} with {carb_base}",
      east_asian: "{main_protein} Teishoku with {carb_base}",
      mediterranean: "{main_protein} with {veg_side} & {carb_base}",
      latin_american: "{main_protein} with {carb_base} & {veg_side}",
      middle_eastern: "{main_protein} with {carb_base} & {veg_side}",
      global: "{main_protein} with {carb_base} & {veg_side}",
    },
  },
  {
    key: "dinner-light",
    mealType: "dinner",
    roles: [plateMain(MEAT_FIRST), veg(false), carb, fat, fermented],
    names: all("{main_protein}, {veg_side} & {carb_base}"),
  },
  {
    key: "dinner-hearty",
    mealType: "dinner",
    roles: [plateMain(PLANT_FIRST), legume(false), carb, veg(true), fat, fermented],
    names: all("{main_protein} & {second_protein} with {carb_base}"),
  },

  // Snack
  {
    key: "snack-nuts",
    mealType: "snack",
    roles: [snackFat, fruit(false)],
    names: all("{fat_add} & {fruit}"),
  },
  {
    key: "snack-dairy",
    mealType: "snack",
    roles: [main(["dairy"]), fruit(false)],
    names: all("{main_protein} with {fruit}"),
  },
  {
    key: "snack-dairy-nuts",
    mealType: "snack",
    roles: [main(["dairy"]), snackFat],
    names: {
      indian: "{main_protein} & {fat_add}",
      mediterranean: "{main_protein} & {fat_add}",
      latin_american: "{main_protein} with {fat_add}",
      global: "{main_protein} & {fat_add}",
    },
  },
  {
    key: "snack-chai",
    mealType: "snack",
    roles: [drink, snackFat],
    names: { indian: "{drink} & {fat_add}" },
  },
  {
    key: "snack-savory",
    mealType: "snack",
    roles: [main(["plant_protein"]), veg(false)],
    names: {
      indian: "{main_protein} & {veg_side}",
      east_asian: "{main_protein} with {veg_side}",
      middle_eastern: "{main_protein} with {veg_side}",
    },
  },
];

/** Cuisines where fish is a normal breakfast protein. */
const FISH_BREAKFAST = new Set<ResolvedCulinary>(["east_asian"]);

export const MEAL_ARCHETYPES: MealArchetype[] = CUISINES.flatMap((cuisine) =>
  SHAPES.flatMap((shape): MealArchetype[] => {
    const nameTemplate = shape.names[cuisine];
    if (!nameTemplate) return [];
    const roles = shape.roles.map((r) =>
      r.exclude === "meat_fish" && FISH_BREAKFAST.has(cuisine) ? { ...r, exclude: "meat" as const } : r
    );
    return [{ id: `${cuisine}-${shape.key}`, cuisine, mealType: shape.mealType, roles, nameTemplate }];
  })
);
