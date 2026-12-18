/**
 * Meal archetypes: the shapes a meal can take (which food roles it fills)
 * and how it is named. Names come only from the foods chosen for a meal, so
 * a meal's name never mentions a food it doesn't contain.
 * See .scratch/deterministic-plans/spec.md §D2 step 2.
 */
import type { DietaryPreference, FoodCategory, MealTime } from "../../../../shared/plans/regionalDatabases";

export const CUISINES = ["indian"] as const;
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
  /** A protein taken along to a mess, canteen or tiffin meal; never in an archetype. */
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

/** Layer 1 Flavor-First rotating modifiers applied over shared protein/carb bases. */
type FlavorFirstVariant = {
  flavorMaker: string;
  crunchTopper: string;
  /** Short flavor note appended when plating or naming repeated base meals. */
  finishNote: string;
};

const FLAVOR_MAKERS = [
  "mint-coriander chutney & chaat masala",
  "jeera-hing tadka & roasted garlic",
  "karuveppilai-mustard tempering & lemon",
  "achari pickle spice & kasuri methi",
  "coconut-chilli podi & lime",
  "roasted cumin curd drizzle & black salt",
] as const;

const CRUNCH_TOPPERS = [
  "roasted peanuts",
  "dry-roasted chana dal",
  "toasted sesame & pumpkin seeds",
  "kachumber cucumber-onion crunch",
  "roasted makhana crumble",
] as const;

type FlavorFirstFilter = {
  allergies?: readonly string[];
  avoid?: readonly string[];
  diet?: string;
  fasting?: boolean;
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
    when: (f) => f.diet === "jain" || f.fasting === true,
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
 * repeated protein/carb pairings stay distinct across the week.
 */
export function rotateFlavorFirstVariant(
  archetypeId: string,
  _cuisine: ResolvedCulinary,
  seed = 0,
  filters?: FlavorFirstFilter,
): FlavorFirstVariant {
  let hash = Math.abs(Math.trunc(seed));
  for (let i = 0; i < archetypeId.length; i++) {
    hash = (hash * 31 + archetypeId.charCodeAt(i)) >>> 0;
  }
  const safeFlavors = FLAVOR_MAKERS.filter((item) => isModifierSafe(item, filters));
  const safeCrunches = CRUNCH_TOPPERS.filter((item) => isModifierSafe(item, filters));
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
const DAY_SLOTS: Record<2 | 3 | 4 | 5, { mealType: MealType; calorieRatio: number }[]> = {
  // Ramzan: Sehri before dawn (breakfast foods: slow carbs, curd, milk) and
  // Iftar after sunset, the bigger meal.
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

/** 3-slot Ramzan schedule: Sehri pre-dawn, Iftar sunset meal, and Post-Taraweeh recovery snack. */
const RAMZAN_THREE: { mealType: MealType; calorieRatio: number }[] = [
  { mealType: "breakfast", calorieRatio: 0.36 },
  { mealType: "dinner", calorieRatio: 0.46 },
  { mealType: "snack", calorieRatio: 0.18 },
];

/**
 * No breakfast: the day starts at lunch. With three meals the third is an
 * evening snack (chai time) between lunch and dinner.
 */
const NO_BREAKFAST: Record<2 | 3, { mealType: MealType; calorieRatio: number }[]> = {
  2: [
    { mealType: "lunch", calorieRatio: 0.45 },
    { mealType: "dinner", calorieRatio: 0.55 },
  ],
  3: [
    { mealType: "lunch", calorieRatio: 0.4 },
    { mealType: "snack", calorieRatio: 0.18 },
    { mealType: "dinner", calorieRatio: 0.42 },
  ],
};

/** The day's meal slots, in eating order, for a cuisine, meal count, Ramzan schedule and breakfast choice. */
export function daySlots(cuisine: string, mealsPerDay: 2 | 3 | 4 | 5, ramzanMode = false, skipBreakfast = false) {
  if (ramzanMode && mealsPerDay === 3) return RAMZAN_THREE;
  if (skipBreakfast && !ramzanMode && (mealsPerDay === 2 || mealsPerDay === 3)) return NO_BREAKFAST[mealsPerDay];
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

type Shape = { key: string; mealType: MealType; roles: RoleSpec[]; nameTemplate: string };

// --- Shapes ----------------------------------------------------------------------

const SHAPES: Shape[] = [
  // Breakfast
  {
    key: "bf-plate",
    mealType: "breakfast",
    roles: [breakfastMain(MEAT_FIRST), carb, fruit(true), fat],
    nameTemplate: "{main_protein} & {carb_base}",
  },
  {
    key: "bf-bowl",
    mealType: "breakfast",
    roles: [breakfastMain(DAIRY_FIRST), fruit(false), carb, fat],
    nameTemplate: "{carb_base}, {main_protein} & {fruit}",
  },
  {
    key: "bf-savory",
    mealType: "breakfast",
    roles: [carb, breakfastMain(PLANT_FIRST), veg(true), fruit(true)],
    nameTemplate: "{carb_base} with {main_protein}",
  },

  // Lunch
  {
    key: "lunch-plate",
    mealType: "lunch",
    roles: [plateMain(MEAT_FIRST), carb, veg(false), fat, fermented],
    nameTemplate: "{main_protein} with {carb_base} & {veg_side}",
  },
  {
    key: "lunch-duo",
    mealType: "lunch",
    roles: [plateMain(MEAT_FIRST), legume(false), carb, veg(true), fat, fermented],
    nameTemplate: "{main_protein} Thali with {second_protein} & {carb_base}",
  },
  {
    key: "lunch-legume",
    mealType: "lunch",
    roles: [plateMain(PLANT_FIRST), carb, veg(false), fat, fermented],
    nameTemplate: "{main_protein} & {carb_base} Thali",
  },

  // Dinner
  {
    key: "dinner-plate",
    mealType: "dinner",
    roles: [plateMain(MEAT_FIRST), carb, veg(false), fat, fermented],
    nameTemplate: "{main_protein} with {carb_base}",
  },
  {
    key: "dinner-light",
    mealType: "dinner",
    roles: [plateMain(MEAT_FIRST), veg(false), carb, fat, fermented],
    nameTemplate: "{main_protein}, {veg_side} & {carb_base}",
  },
  {
    key: "dinner-hearty",
    mealType: "dinner",
    roles: [plateMain(PLANT_FIRST), legume(false), carb, veg(true), fat, fermented],
    nameTemplate: "{main_protein} & {second_protein} with {carb_base}",
  },

  // Snack
  {
    key: "snack-nuts",
    mealType: "snack",
    roles: [snackFat, fruit(false)],
    nameTemplate: "{fat_add} & {fruit}",
  },
  {
    key: "snack-dairy",
    mealType: "snack",
    roles: [main(["dairy"]), fruit(false)],
    nameTemplate: "{main_protein} with {fruit}",
  },
  {
    key: "snack-dairy-nuts",
    mealType: "snack",
    roles: [main(["dairy"]), snackFat],
    nameTemplate: "{main_protein} & {fat_add}",
  },
  {
    key: "snack-chai",
    mealType: "snack",
    roles: [drink, snackFat],
    nameTemplate: "{drink} & {fat_add}",
  },
  {
    key: "snack-savory",
    mealType: "snack",
    roles: [main(["plant_protein"]), veg(false)],
    nameTemplate: "{main_protein} & {veg_side}",
  },
];

export const MEAL_ARCHETYPES: MealArchetype[] = SHAPES.map((shape) => ({
  id: `indian-${shape.key}`,
  cuisine: "indian",
  mealType: shape.mealType,
  roles: shape.roles,
  nameTemplate: shape.nameTemplate,
}));
