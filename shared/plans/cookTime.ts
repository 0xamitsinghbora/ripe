/**
 * How long plan foods take to make, and what has to be done ahead (ISS-070,
 * ISS-071). The plan engine keeps each meal inside the minutes the user has
 * for it; leftovers and prep reminders come from the same table.
 *
 * Times are for a home cook making one or two servings: `active` is hands-on
 * (chopping, rolling roti, stirring a tadka), `passive` is waiting on the day
 * (dal in the cooker, rice on the boil, idlis steaming). Overnight work
 * (soaking rajma, fermenting batter, setting curd) is `prep`, done the
 * evening before, and is not counted in the meal's minutes.
 *
 * India first: every Indian food has its own row. Other cuisines' foods fall
 * back to rules on the name.
 */
import type { FoodTemplate } from "./regionalDatabases";

/** Work done ahead of the day a food is eaten. */
export type PrepKind = "soak" | "sprout" | "ferment" | "set_curd" | "strain_curd" | "marinate";

export type CookSpec = {
  /** Hands-on minutes. */
  active: number;
  /** Hands-off minutes on the day, without a pressure cooker. */
  passive: number;
  /** Hands-off minutes with a pressure cooker, when it shortens them. */
  pressureCooker?: number;
  /** Done the evening before (two evenings for sprouts). */
  prep?: PrepKind;
  /**
   * Days it keeps in the fridge once cooked: dal, rajma and sabzi keep, so
   * they can be cooked once and eaten twice (tonight's dinner, tomorrow's
   * tiffin). 0: eaten fresh (dosa, poha, fried eggs).
   */
  keepsDays: number;
};

/** Evenings before the day a prep step starts: sprouts take two nights (soak, then sprout). */
export const PREP_NIGHTS: Record<PrepKind, 1 | 2> = {
  soak: 1,
  sprout: 2,
  ferment: 1,
  set_curd: 1,
  strain_curd: 1,
  marinate: 1,
};

const spec = (active: number, passive: number, keepsDays: number, extra: Partial<CookSpec> = {}): CookSpec => ({
  active,
  passive,
  keepsDays,
  ...extra,
});

/** Ready to eat: fruit, nuts, oils, bought roasted snacks. */
const READY = spec(0, 0, 0);

const INDIAN: Partial<Record<string, CookSpec>> = {
  // Breads and grains
  "Whole Wheat Roti / Phulka": spec(15, 0, 0),
  "Gluten-Free Jowar / Bajra Roti": spec(20, 0, 0),
  "Methi Thepla": spec(25, 0, 3),
  "Whole Wheat Atta Bread": spec(1, 0, 3),
  "Steamed Brown Rice": spec(3, 35, 1, { pressureCooker: 15 }),
  "Steamed White Rice (Sona Masoori)": spec(3, 20, 1, { pressureCooker: 10 }),
  "Curd Rice (Thayir Sadam)": spec(5, 20, 1, { pressureCooker: 10 }),
  "Vegetable Poha with Peanuts": spec(15, 0, 0),
  "Dahi Poha (Soaked Flattened Rice with Curd)": spec(5, 0, 0),
  "Rava Upma with Vegetables": spec(15, 0, 0),
  "Masala Vegetable Oats Khichdi": spec(10, 10, 0),
  "Overnight Oats Soaked in Milk": spec(3, 0, 1, { prep: "soak" }),
  "Besan (Gram Flour) Chilla": spec(15, 0, 0),
  "Moong Dal Chilla (Jain Friendly)": spec(15, 0, 0, { prep: "soak" }),
  "Steamed Idli": spec(10, 15, 1, { prep: "ferment" }),
  "Plain Dosa": spec(15, 0, 0, { prep: "ferment" }),
  "Khaman Dhokla": spec(15, 20, 2),
  "Boiled Sweet Potato (Shakarkandi)": spec(2, 25, 2, { pressureCooker: 10 }),

  // Dals, beans and curries
  "Yellow Moong Dal Tadka (Jain Friendly)": spec(10, 25, 2, { pressureCooker: 12 }),
  "Toor / Arhar Dal Fry": spec(10, 35, 2, { pressureCooker: 15 }),
  "Sambar (Toor Dal & Vegetables)": spec(15, 30, 2, { pressureCooker: 15 }),
  "Cholar Dal (Bengal Gram)": spec(10, 40, 2, { pressureCooker: 15, prep: "soak" }),
  "Rajma Masala (Red Kidney Beans)": spec(15, 90, 2, { pressureCooker: 30, prep: "soak" }),
  "Chole Masala (Chickpeas Curry)": spec(15, 75, 2, { pressureCooker: 25, prep: "soak" }),
  "Kala Chana Masala (Black Chickpeas)": spec(15, 75, 2, { pressureCooker: 25, prep: "soak" }),
  "Matki Usal (Sprouted Moth Beans)": spec(15, 15, 2, { pressureCooker: 8, prep: "sprout" }),
  "High-Protein Soya Chunks Curry": spec(15, 15, 2),
  "Soya Keema (Soya Granules Bhurji)": spec(15, 5, 1),
  "Soya Chunks Chaat (Kettle-Soaked)": spec(5, 10, 1),
  "Sprouted Moong Chaat with Lemon": spec(5, 0, 1, { prep: "sprout" }),
  "Sprouted Kala Chana Chaat": spec(5, 0, 1, { prep: "sprout" }),
  "Firm Tofu Masala (Pan-Seared)": spec(15, 5, 1),
  "Tofu Bhurji (Scrambled Spiced Tofu)": spec(10, 0, 1),
  "Spiced Sattu Sharbat (Roasted Gram Drink)": spec(2, 0, 0),

  // Paneer, curd and milk
  "Low-Fat Paneer Bhurji": spec(10, 0, 1),
  "Skimmed-Milk Paneer Tikka (Grilled)": spec(10, 15, 1, { prep: "marinate" }),
  "Palak Paneer (Spinach Cottage Cheese)": spec(20, 10, 1),
  "Fresh Paneer Cubes": spec(1, 0, 2),
  "Hung Curd (Low-Fat Chakka)": spec(2, 0, 3, { prep: "strain_curd" }),
  "Fresh Homemade Dahi (Curd)": spec(1, 0, 2, { prep: "set_curd" }),
  "Spiced Chaas (Mint-Jeera Buttermilk)": spec(3, 0, 1),
  "Toned Milk (Glass)": spec(1, 3, 2),
  "Sattu Shake (Roasted Gram with Milk)": spec(3, 0, 0),
  "Vrat Paneer Bhurji (No Onion)": spec(10, 0, 1),

  // Eggs, chicken and fish
  "Boiled Eggs (Desi / Farm)": spec(2, 10, 2),
  "Masala Egg Bhurji": spec(10, 0, 0),
  "Egg White Bhurji (Anda Safedi)": spec(10, 0, 0),
  "Homestyle Chicken Curry (Skinless Breast)": spec(20, 30, 2, { pressureCooker: 15 }),
  "Tawa Grilled Chicken Tikka": spec(10, 15, 1, { prep: "marinate" }),
  "Tawa Rohu / Surmai Fish Fillet": spec(5, 10, 0, { prep: "marinate" }),
  "Macher Jhol (Bengali Fish Curry)": spec(20, 20, 1),

  // Vegetables
  "Kachumber Salad (Cucumber & Tomato with Lemon)": spec(8, 0, 0),
  "Mixed Seasonal Sabzi (Bhindi / Gobhi / Beans)": spec(15, 15, 1),
  "Sautéed Palak (Spinach Saag)": spec(10, 5, 1),
  "Gajar Matar Sabzi (Carrots & Peas)": spec(10, 15, 1),
  "Steamed Lauki / Tori Sabzi": spec(10, 15, 1, { pressureCooker: 5 }),
  "Raw Banana (Kacha Kela) Poriyal": spec(15, 10, 1),
  "Beans Poriyal with Coconut": spec(15, 10, 1),
  "Vrat Aloo Jeera (Sendha Namak)": spec(10, 15, 1, { pressureCooker: 5 }),
  "Sabudana Khichdi (Vrat)": spec(15, 5, 0, { prep: "soak" }),
  "Kuttu Atta Roti (Buckwheat, Vrat)": spec(20, 0, 0),
  "Rajgira Roti (Amaranth, Vrat)": spec(20, 0, 0),

  // Fruit (washed, peeled or cut)
  "Fresh Banana (Kela)": READY,
  "Fresh Papaya Cubes": spec(3, 0, 0),
  "Fresh Mango Cubes (Aam)": spec(3, 0, 0),
  "Fresh Guava / Apple": spec(2, 0, 0),
  "Fresh Pomegranate Arils (Anar)": spec(5, 0, 0),

  // Snacks, drinks and fats
  "Masala Chai (Less Sugar)": spec(5, 5, 0),
  "South Indian Filter Coffee": spec(5, 5, 0),
  "Kanji (Fermented Black Carrot Drink)": spec(1, 0, 5),
  "Roasted Makhana (Fox Nuts)": spec(5, 5, 7),
  "Roasted Bhuna Chana (Bengal Gram)": READY,
  "Roasted Soy Nuts (Masala)": READY,
  "Bhuna Moongphali (Roasted Peanuts)": READY,
  "Raw Badam & Akhrot (Almonds & Walnuts)": READY,
  "Roasted Flax & Pumpkin Seeds": READY,
  "Pure Desi Cow Ghee": READY,
  "Cold-Pressed Mustard Oil": READY,
  "Groundnut Oil (Moongphali Tel)": READY,
  "Coconut Oil (Nariyal Tel)": READY,
  "Gingelly Oil (Nallennai / Til Tel)": READY,
};

/** Other cuisines: rules on the name, checked in order. */
const RULES: { pattern: RegExp; spec: CookSpec }[] = [
  { pattern: /\b(oil|ghee|butter|nuts?|almonds?|walnuts?|seeds?|olives?)\b/i, spec: READY },
  { pattern: /\b(tea|coffee|matcha)\b/i, spec: spec(5, 3, 0) },
  { pattern: /\b(yogurt|yoghurt|labneh|kefir|cheese|milk|cottage)\b/i, spec: spec(1, 0, 2) },
  { pattern: /\b(kimchi|sauerkraut|pickled|miso)\b/i, spec: spec(1, 0, 7) },
  { pattern: /\b(salad|fresh|raw|hummus|tabbouleh|bread|tortillas?|pita|avocado)\b/i, spec: spec(5, 0, 1) },
  { pattern: /\b(overnight|soaked)\b/i, spec: spec(3, 0, 1, { prep: "soak" }) },
  { pattern: /\b(beans|lentils?|chickpeas?|stew|chili|curry|braised|soup|dal)\b/i, spec: spec(15, 40, 3, { pressureCooker: 20 }) },
  { pattern: /\b(baked|roasted|grilled|seared|fillet|tikka|kebab)\b/i, spec: spec(10, 20, 1) },
  { pattern: /\b(rice|quinoa|couscous|bulgur|noodles?|soba|pasta|farro|barley)\b/i, spec: spec(3, 20, 2, { pressureCooker: 10 }) },
  { pattern: /\b(eggs?|omelet(te)?|scrambled|tofu|tempeh)\b/i, spec: spec(10, 0, 1) },
  { pattern: /\b(oats|oatmeal|porridge)\b/i, spec: spec(5, 5, 0) },
];

/** How long a food takes and what it needs ahead. Unknown foods: a stovetop dish. */
export function cookSpec(food: Pick<FoodTemplate, "name" | "category">): CookSpec {
  const own = INDIAN[food.name];
  if (own) return own;
  for (const rule of RULES) if (rule.pattern.test(food.name)) return rule.spec;
  if (food.category === "fruit") return spec(2, 0, 0);
  if (food.category === "fat") return READY;
  if (food.category === "beverage") return spec(5, 3, 0);
  return spec(15, 10, 1);
}

/** Whether the table has a row of its own for the food (a test checks every Indian food does). */
export function hasOwnCookSpec(name: string): boolean {
  return name in INDIAN;
}

/** Minutes on the day for one food: hands-on, and hands-off (shorter with a pressure cooker). */
export function foodMinutes(
  food: Pick<FoodTemplate, "name" | "category">,
  pressureCooker: boolean,
  leftover = false
): { active: number; passive: number } {
  // Reheating last night's dal: a couple of minutes on the stove or in the microwave.
  if (leftover) return { active: 3, passive: 0 };
  const s = cookSpec(food);
  return { active: s.active, passive: pressureCooker && s.pressureCooker !== undefined ? s.pressureCooker : s.passive };
}

/**
 * Minutes from starting to eating, for one cook: the hands-on work one after
 * another, with the waiting (dal in the cooker) running alongside it.
 * Rounded up to 5 minutes; 0 for a meal with nothing to make.
 */
export function mealMinutes(parts: readonly { active: number; passive: number }[]): { active: number; total: number } {
  const active = parts.reduce((sum, p) => sum + p.active, 0);
  const total = Math.max(active, ...parts.map((p) => p.active + p.passive), 0);
  const up = (n: number) => (n === 0 ? 0 : Math.ceil(n / 5) * 5);
  return { active: up(active), total: up(total) };
}
