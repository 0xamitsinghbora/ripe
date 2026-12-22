/**
 * Portion priors: how many grams a household measure actually weighs.
 *
 * This replaces the LLM's gram guessing. It is a lookup table, which makes it
 * predictable and auditable rather than plausible-sounding — and it is honest
 * about being an approximation. When a scale reading is available it always
 * wins; these numbers are only for when it isn't.
 *
 * Values are typical edible-portion masses drawn from standard USDA household
 * measures.
 */

/** Generic mass for a measure when the food itself has no specific entry. */
const GENERIC_MEASURE_GRAMS: Record<string, number> = {
  cup: 240,
  tablespoon: 15,
  teaspoon: 5,
  handful: 30,
  scoop: 30,
  bowl: 250,
  // A standard katori holds about 150 ml (NIN household measures).
  katori: 150,
  plate: 350,
  glass: 240,
  mug: 250,
  can: 330,
  bottle: 500,
  serving: 100,
  slice: 30,
  piece: 60,
  clove: 3,
  strip: 12,
  fillet: 150,
  breast: 174,
  patty: 100,
  square: 10,
  stick: 14,
  sheet: 30,
};

/**
 * Mass of one countable item, keyed by a substring of the food name.
 *
 * Ordered longest-key-first at lookup time so "chicken breast" wins over
 * "chicken". Keys are matched against the lowercased food name.
 */
const ITEM_GRAMS: Record<string, number> = {
  // Eggs and dairy
  egg: 50,
  "egg white": 33,
  "egg yolk": 17,
  "cheese slice": 21,
  mozzarella: 28,

  // Bread and grains
  bread: 28,
  toast: 28,
  bagel: 98,
  "english muffin": 57,
  croissant: 57,
  tortilla: 45,
  roti: 45,
  chapati: 45,
  idli: 40,
  naan: 90,
  pancake: 38,
  waffle: 35,
  "pizza slice": 107,
  pizza: 107,
  cracker: 3,
  cookie: 16,
  biscuit: 8,
  marie: 7,
  "marie biscuit": 7,
  "rice cake": 9,

  // Fruit
  apple: 182,
  banana: 118,
  orange: 131,
  pear: 178,
  peach: 150,
  plum: 66,
  kiwi: 69,
  mango: 200,
  avocado: 150,
  lemon: 58,
  lime: 67,
  grape: 5,
  strawberry: 12,
  date: 8,
  fig: 50,
  apricot: 35,

  // Vegetables
  potato: 173,
  "sweet potato": 130,
  tomato: 123,
  onion: 110,
  carrot: 61,
  cucumber: 301,
  "bell pepper": 119,
  pepper: 119,
  mushroom: 18,
  "lettuce leaf": 10,
  broccoli: 148,
  cauliflower: 100,
  zucchini: 196,
  eggplant: 458,
  corn: 90,

  // Protein
  "chicken breast": 174,
  "chicken thigh": 111,
  "chicken wing": 34,
  "chicken drumstick": 71,
  steak: 220,
  "pork chop": 150,
  sausage: 75,
  bacon: 12,
  "hot dog": 52,
  meatball: 30,
  burger: 150,
  "beef patty": 113,
  "salmon fillet": 170,
  "fish fillet": 150,
  shrimp: 11,
  tofu: 122,

  // Nuts and legumes
  almond: 1.2,
  walnut: 4,
  cashew: 1.6,
  peanut: 1,
  chia: 12,
  "chia seeds": 12,
  flax: 10,
  "flax seeds": 10,
  flaxseed: 10,

  // Condiments and sides
  chutney: 30,

  // Sweets and misc
  "chocolate square": 10,
  donut: 60,
  muffin: 113,
  "candy bar": 45,
  "ice cream scoop": 66,
};

/**
 * Food-specific overrides for household measures, where the generic value would
 * be badly wrong. Keyed by `"<measure>:<food substring>"`.
 */
const MEASURE_OVERRIDES: Record<string, number> = {
  "cup:rice": 158,
  "cup:cooked rice": 158,
  "cup:pasta": 140,
  "cup:flour": 125,
  "cup:sugar": 200,
  "cup:oats": 81,
  "cup:milk": 244,
  "cup:yogurt": 245,
  "cup:berries": 145,
  "cup:spinach": 30,
  "cup:lettuce": 36,
  "cup:broccoli": 91,
  "cup:cauliflower": 107,
  "cup:carrot": 128,
  "cup:tomato": 180,
  "cup:onion": 160,
  "cup:mushroom": 70,
  "cup:peas": 145,
  "cup:corn": 145,
  "cup:potato": 150,
  "cup:cabbage": 89,
  "cup:beans": 177,
  "cup:lentils": 198,
  "cup:cereal": 30,
  "cup:popcorn": 8,
  "cup:broth": 240,
  "cup:soup": 245,
  "tablespoon:oil": 14,
  "tablespoon:butter": 14,
  "tablespoon:honey": 21,
  "tablespoon:peanut butter": 16,
  "tablespoon:mayonnaise": 14,
  "tablespoon:flour": 8,
  "tablespoon:sugar": 12,
  "teaspoon:oil": 4.5,
  "teaspoon:sugar": 4,
  "teaspoon:salt": 6,
  "slice:bread": 28,
  "slice:toast": 28,
  "slice:cheese": 21,
  "slice:pizza": 107,
  "slice:bacon": 12,
  "slice:tomato": 20,
  "slice:cake": 80,
  "slice:watermelon": 286,
  // Cooked poha is fluffy (~0.64 g/ml in a 250 ml bowl); matches meal-plan defaultGrams.
  "bowl:poha": 160,
};

/** Multipliers applied when the user says small/medium/large. */
export const SIZE_MULTIPLIER: Record<string, number> = {
  tiny: 0.5,
  small: 0.7,
  medium: 1,
  regular: 1,
  average: 1,
  big: 1.4,
  large: 1.4,
  huge: 1.8,
  extra: 1.8,
};

/** Fallback mass for an unrecognized food with no measure and no count. */
export const DEFAULT_PORTION_GRAMS = 100;

export function longestKeyMatch(
  table: Record<string, number>,
  food: string
): number | null {
  let best: { key: string; value: number } | null = null;
  for (const [key, value] of Object.entries(table)) {
    if (!food.includes(key)) continue;
    if (!best || key.length > best.key.length) best = { key, value };
  }
  return best?.value ?? null;
}

/**
 * Grams for one unit of `measure` of `food`.
 *
 * @returns The mass, or `null` when the measure is unknown.
 */
export function measureToGrams(measure: string, food: string): number | null {
  const normalizedFood = food.toLowerCase();

  const overrideKeys = Object.keys(MEASURE_OVERRIDES).filter((key) =>
    key.startsWith(`${measure}:`)
  );
  let bestOverride: { key: string; value: number } | null = null;
  for (const key of overrideKeys) {
    const foodPart = key.slice(measure.length + 1);
    if (!normalizedFood.includes(foodPart)) continue;
    if (!bestOverride || foodPart.length > bestOverride.key.length) {
      bestOverride = { key: foodPart, value: MEASURE_OVERRIDES[key] };
    }
  }
  if (bestOverride) return bestOverride.value;

  return GENERIC_MEASURE_GRAMS[measure] ?? null;
}

/**
 * Grams for one countable unit of `food` ("2 eggs" → 50 each).
 *
 * @returns The mass, or `null` when the food isn't in the table.
 */
export function itemToGrams(food: string): number | null {
  return longestKeyMatch(ITEM_GRAMS, food.toLowerCase());
}

/**
 * Grams per millilitre of a served food, for turning a container's volume
 * into weight. Approximate values in the spirit of the FAO/INFOODS
 * density database; keyed by a substring of the food name, longest key wins.
 * Liquids and wet curries sit near 1; fluffy or dry foods well below it.
 */
const DENSITY_G_PER_ML: Record<string, number> = {
  // Liquids
  water: 1,
  milk: 1.03,
  chaas: 1.01,
  buttermilk: 1.01,
  lassi: 1.05,
  juice: 1.04,
  tea: 1,
  chai: 1.01,
  coffee: 1,
  soup: 1,
  rasam: 1,
  // Wet dishes
  dal: 1.02,
  daal: 1.02,
  sambar: 1.02,
  kadhi: 1.03,
  curry: 1,
  gravy: 1,
  rajma: 0.95,
  chole: 0.95,
  chana: 0.95,
  curd: 1.03,
  dahi: 1.03,
  yogurt: 1.03,
  raita: 1.03,
  kheer: 1.05,
  payasam: 1.05,
  khichdi: 0.95,
  halwa: 1.1,
  // Cooked grains
  rice: 0.8,
  chawal: 0.8,
  biryani: 0.75,
  pulao: 0.75,
  upma: 0.75,
  pongal: 0.9,
  oats: 0.85,
  porridge: 0.95,
  dalia: 0.85,
  poha: 0.45,
  // Vegetables and dry dishes
  sabzi: 0.6,
  sabji: 0.6,
  bhaji: 0.6,
  aloo: 0.65,
  paneer: 0.7,
  salad: 0.35,
  sprouts: 0.5,
  chaat: 0.55,
  // Dry snacks
  namkeen: 0.4,
  bhujia: 0.4,
  cornflakes: 0.12,
  muesli: 0.4,
  nuts: 0.6,
  makhana: 0.1,
};

/** Density when the food isn't in the table: a mixed cooked dish. */
const DEFAULT_DENSITY_G_PER_ML = 0.9;

/** Grams per millilitre of `food` as served. */
export function densityOf(food: string): number {
  return longestKeyMatch(DENSITY_G_PER_ML, food.toLowerCase()) ?? DEFAULT_DENSITY_G_PER_ML;
}

/**
 * The plausible range for a guessed portion of a food whose typical portion
 * is `typicalGrams`: a quarter of it to four times it. A guess
 * outside it (a 450 g roti) is more likely a misread than a meal.
 */
export function portionRange(typicalGrams: number): { min: number; max: number } {
  const typical = Math.max(1, typicalGrams);
  return { min: Math.max(5, Math.round(typical / 4)), max: Math.round(typical * 4) };
}
