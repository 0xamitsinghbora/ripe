import { round1 } from "../math";

/**
 * The unit people actually measure a food in.
 *
 * Amounts are stored as grams everywhere (nutrition is per 100 g), but nobody
 * thinks of milk in grams or rotis by weight. This picks a display unit from
 * the food's name: millilitres for drinks, a count for things eaten whole
 * (rotis, eggs, bananas, slices of bread), and grams for everything else
 * (biryani, rice, dal, curry). Large amounts switch to kg / L.
 *
 * Matching is by keyword on the lowercased name, so it works for both FDC
 * descriptions ("Milk, whole, 3.25% milkfat") and plain phrases ("masala
 * chai"). Dish words are checked first so "egg fried rice" is weighed, not
 * counted, and "Chocolate, milk" is not shown in millilitres.
 */

type AmountUnit = "g" | "ml" | "piece" | "slice";

type FoodUnit = {
  unit: AmountUnit;
  /** Grams in one unit (density for ml, typical weight for a piece). */
  gramsPerUnit: number;
  /** Natural step for − / + controls, in the unit. */
  step: number;
};

type Rule = { pattern: RegExp; unit: FoodUnit };

const grams: FoodUnit = { unit: "g", gramsPerUnit: 1, step: 25 };
const ml = (density = 1): FoodUnit => ({ unit: "ml", gramsPerUnit: density, step: 50 });
const piece = (g: number): FoodUnit => ({ unit: "piece", gramsPerUnit: g, step: 1 });
const slice = (g: number): FoodUnit => ({ unit: "slice", gramsPerUnit: g, step: 1 });

const word = (words: string) => new RegExp(`\\b(?:${words})\\b`);

const RULES: Rule[] = [
  // Dishes and things eaten by weight, even when they mention a drink or a
  // countable food ("egg fried rice", "cereal with milk", "milk chocolate").
  {
    pattern: word(
      "biryani|pulao|pilaf|rice|khichdi|curry|dal|daal|sabzi|sabji|salad|soup|stew|pie|tart|sauce|ketchup|jam|chutney|pickles?|" +
        "pasta|noodles?|chocolate|powder|cheese|yogh?urt|curd|dahi|ice cream|pudding|kheer|halwa|cake|" +
        "omelet|omelette|scrambled|eggplant|cereal|oats|oatmeal|porridge|poha|upma|chips|fries|nuts|seeds|" +
        // Made from milk but eaten by weight ("skimmed-milk paneer tikka").
        "paneer|tikka|tofu|bhurji|chilla|cheela|kofta|khoya|mawa|" +
        // Cooked vegetable dishes, even when named after a countable fruit.
        "poriyal|thoran|kootu|avial|bharta|bhaji"
    ),
    unit: grams,
  },

  // Drinks, in millilitres. Density turns grams into ml.
  { pattern: word("oil"), unit: ml(0.92) },
  { pattern: word("milk|lassi|milkshake|shake|smoothie"), unit: ml(1.03) },
  { pattern: word("juice|cola|soda|soft drink|lemonade|sharbat|energy drink"), unit: ml(1.04) },
  {
    pattern: word(
      "chai|tea|coffee|latte|cappuccino|espresso|americano|water|buttermilk|chaas|kombucha|" +
        "nimbu pani|beer|wine|whisky|whiskey|vodka|rum|gin"
    ),
    unit: ml(1),
  },

  // Eaten whole, counted. Specific names before generic ones.
  { pattern: word("roti|rotis|chapati|chapatis|phulka|phulkas"), unit: piece(40) },
  { pattern: word("paratha|parathas"), unit: piece(80) },
  { pattern: word("naan|naans"), unit: piece(90) },
  { pattern: word("puri|puris|poori|pooris"), unit: piece(25) },
  { pattern: word("bhatura|bhaturas"), unit: piece(70) },
  { pattern: word("idli|idlis"), unit: piece(40) },
  { pattern: word("dosa|dosas"), unit: piece(90) },
  { pattern: word("uttapam|uthappam"), unit: piece(120) },
  { pattern: word("thepla|theplas"), unit: piece(40) },
  { pattern: word("dhokla|dhoklas"), unit: piece(30) },
  { pattern: word("vada|vadas|wada"), unit: piece(45) },
  { pattern: word("samosa|samosas"), unit: piece(60) },
  { pattern: word("kachori|kachoris"), unit: piece(50) },
  { pattern: word("gulab jamun|rasgulla|rasgullas"), unit: piece(40) },
  { pattern: word("ladoo|laddu|laddoo|ladoos|laddus"), unit: piece(35) },
  { pattern: word("momo|momos|dumplings?|gyoza"), unit: piece(25) },
  { pattern: word("spring rolls?"), unit: piece(60) },
  { pattern: word("falafel|falafels"), unit: piece(17) },
  { pattern: word("egg whites?"), unit: piece(33) },
  { pattern: word("egg yolks?"), unit: piece(17) },
  { pattern: word("eggs?"), unit: piece(50) },
  { pattern: word("medjool"), unit: piece(24) },
  { pattern: word("dates?"), unit: piece(8) },
  { pattern: word("bananas?"), unit: piece(118) },
  { pattern: word("apples?"), unit: piece(182) },
  { pattern: word("oranges?"), unit: piece(131) },
  { pattern: word("tangerines?|mandarins?"), unit: piece(88) },
  { pattern: word("mangoe?s?"), unit: piece(200) },
  { pattern: word("pears?"), unit: piece(178) },
  { pattern: word("peach|peaches"), unit: piece(150) },
  { pattern: word("guavas?"), unit: piece(100) },
  { pattern: word("kiwis?|kiwifruit"), unit: piece(69) },
  { pattern: word("plums?"), unit: piece(66) },
  { pattern: word("bagels?"), unit: piece(98) },
  { pattern: word("croissants?"), unit: piece(57) },
  { pattern: word("muffins?"), unit: piece(113) },
  { pattern: word("donuts?|doughnuts?"), unit: piece(60) },
  { pattern: word("cookies?"), unit: piece(16) },
  { pattern: word("biscuits?|rusks?"), unit: piece(8) },
  { pattern: word("tortillas?"), unit: piece(45) },
  { pattern: word("tacos?"), unit: piece(150) },
  { pattern: word("burgers?|hamburgers?|cheeseburgers?"), unit: piece(200) },
  { pattern: word("hot dogs?|frankfurter"), unit: piece(100) },
  { pattern: word("sausages?"), unit: piece(75) },
  { pattern: word("meatballs?"), unit: piece(30) },
  { pattern: word("pancakes?"), unit: piece(38) },
  { pattern: word("waffles?"), unit: piece(35) },
  { pattern: word("wings?"), unit: piece(34) },
  { pattern: word("drumsticks?"), unit: piece(71) },
  { pattern: word("pitas?"), unit: piece(60) },
  { pattern: word("pizza"), unit: slice(107) },
  { pattern: word("bread|toast"), unit: slice(28) },
];

/** The display unit for a food, by name. Falls back to grams. */
export function foodUnit(name: string | undefined): FoodUnit {
  const text = (name ?? "").toLowerCase();
  return RULES.find((rule) => rule.pattern.test(text))?.unit ?? grams;
}

/** Grams → amount in the food's unit (not rounded). */
export function toUnitAmount(unit: FoodUnit, grams: number): number {
  return grams / unit.gramsPerUnit;
}

/** Amount in the food's unit → grams. */
export function toGrams(unit: FoodUnit, amount: number): number {
  return round1(amount * unit.gramsPerUnit);
}

/** Rounds an amount the way people say it: whole pieces >= 2, half below, round ml and grams. */
export function roundAmount(unit: AmountUnit, amount: number): number {
  if (unit === "piece" || unit === "slice") {
    return amount >= 2 ? Math.round(amount) : Math.round(amount * 2) / 2;
  }
  if (amount >= 1000) return Math.round(amount / 50) * 50;
  if (unit === "ml" && amount >= 100) return Math.round(amount / 10) * 10;
  if (amount >= 100) return Math.round(amount / 5) * 5;
  return Math.round(amount);
}

export type AmountParts = {
  value: number;
  /** "g" | "kg" | "ml" | "L" for measures; "piece" | "slice" for counts. */
  unit: "g" | "kg" | "ml" | "L" | "piece" | "slice";
};

/**
 * Grams of a food → what to show. Counts under half a piece (a little egg in
 * a fried rice) fall back to grams rather than showing "0 pieces".
 */
export function amountParts(name: string | undefined, grams: number): AmountParts {
  const unit = foodUnit(name);
  const amount = toUnitAmount(unit, grams);

  if (unit.unit === "piece" || unit.unit === "slice") {
    const count = roundAmount(unit.unit, amount);
    if (count >= 0.5) return { value: count, unit: unit.unit };
    return { value: Math.round(grams), unit: "g" };
  }

  const rounded = roundAmount(unit.unit, amount);
  if (rounded >= 1000) {
    return { value: Math.round(rounded / 100) / 10, unit: unit.unit === "ml" ? "L" : "kg" };
  }
  return { value: rounded, unit: unit.unit };
}

const MAX_AMOUNT: Record<AmountUnit, number> = { g: 5000, ml: 5000, piece: 50, slice: 50 };

function stepSize(unit: FoodUnit, amount: number): number {
  return unit.unit === "g" && amount >= 500 ? 50 : unit.step;
}

/**
 * Grams after one − / + press, snapped to the step grid in the food's unit
 * (237 ml + → 250 ml, 1.3 pcs + → 2 pcs). Returns `null` at the limits.
 */
export function stepGrams(unit: FoodUnit, grams: number, dir: 1 | -1): number | null {
  const amount = toUnitAmount(unit, grams);
  const step = stepSize(unit, amount);
  const eps = 1e-6;
  const next =
    dir === 1
      ? Math.floor(amount / step + eps) * step + step
      : Math.ceil(amount / step - eps) * step - step;
  if (next < step - eps || next > MAX_AMOUNT[unit.unit] + eps) return null;
  return toGrams(unit, next);
}
