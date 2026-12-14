/**
 * Nutrients USDA measures for too few foods to read straight from a row:
 * the six sugars, soluble and insoluble fibre, the fibres gut bacteria
 * ferment (inulin and FOS, GOS, resistant starch, beta-glucan) and iodine.
 * Per ingredient, per 100 g as the recipe lists it, `extrasOf` uses, in order:
 *
 * 1. the ingredient's own measured value (SR Legacy, else Foundation Foods);
 * 2. a measured close relative (sugars: its proportions applied to the
 *    ingredient's own measured total; iodine: its amount);
 * 3. a published typical value or food-group share, marked `estimated` in
 *    PLAN_NUTRIENTS so the app shows it with "≈".
 *
 * Unknown stays 0: a sugar without a breakdown counts as "other sugars".
 */
import type { ExtraKey, SrFood } from "./srLegacy";

export type ExtraNutrients = {
  sucrose: number;
  glucose: number;
  fructose: number;
  lactose: number;
  maltose: number;
  galactose: number;
  solubleFiber: number;
  insolubleFiber: number;
  inulin: number;
  gos: number;
  resistantStarch: number;
  betaGlucan: number;
  iodine: number;
};
export const EXTRA_KEYS = [
  "sucrose", "glucose", "fructose", "lactose", "maltose", "galactose",
  "solubleFiber", "insolubleFiber", "inulin", "gos", "resistantStarch", "betaGlucan", "iodine",
] as const satisfies readonly (keyof ExtraNutrients)[];

const SUGARS = ["sucrose", "glucose", "fructose", "lactose", "maltose", "galactose"] as const;

// --- Sugars ---------------------------------------------------------------------------

const LEGUME = "Lentils, raw"; // sugars almost all sucrose, as in every dry pulse USDA has measured
const CABBAGE = "Cabbage, raw"; // glucose and fructose about equal, as in most leafy and brassica vegetables
const GREEK_NONFAT = "Yogurt, Greek, plain, nonfat (Includes foods for USDA's Food Distribution Program)"; // lactose and some galactose

/** Ingredients with sugars but no breakdown: the measured relative whose proportions they take. */
const SUGAR_LIKE: Record<string, string> = {
  "Soy flour, defatted": LEGUME,
  "Chickpea flour (besan)": LEGUME,
  "Mung beans, mature seeds, raw": LEGUME,
  "Mung beans, mature seeds, sprouted, raw": LEGUME,
  "Mung beans, mature seeds, cooked, boiled, without salt": LEGUME,
  "Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt": LEGUME,
  "Broadbeans (fava beans), mature seeds, cooked, boiled, without salt": LEGUME,
  "Lentils, mature seeds, cooked, boiled, without salt": LEGUME,
  "Quinoa, cooked": LEGUME,
  "Tofu, soft, prepared with calcium sulfate and magnesium chloride (nigari)": LEGUME,
  "Soymilk, original and vanilla, with added calcium, vitamins A and D": LEGUME,
  "Figs, raw": "Figs, dried, uncooked",
  "Pomegranates, raw": "Pomegranate juice, bottled",
  "Oranges, raw, all commercial varieties": "Oranges, raw, navels (Includes foods for USDA's Food Distribution Program)",
  "Guavas, common, raw": "Guava nectar, canned, with added ascorbic acid",
  "Pears, asian, raw": "Pears, raw, bartlett (Includes foods for USDA's Food Distribution Program)",
  "Yogurt, plain, low fat": GREEK_NONFAT,
  "Yogurt, plain, whole milk": GREEK_NONFAT,
  "Yogurt, Greek, plain, whole milk": GREEK_NONFAT,
  "Cheese, mozzarella, whole milk, low moisture": GREEK_NONFAT,
  "Beets, raw": "Beets, raw",
  "Turnips, raw": "Turnips, raw",
  "Nuts, coconut meat, raw": "Nuts, coconut meat, dried (desiccated), sweetened, flaked, packaged",
  "Gourd, dishcloth (towelgourd), cooked, boiled, drained, without salt": "Squash, summer, crookneck and straightneck, cooked, boiled, drained, without salt",
  "Mushrooms, shiitake, cooked, without salt": "Mushrooms, shiitake, raw",
  "Beans, snap, green, cooked, boiled, drained, without salt": "Beans, snap, green, raw",
  "Eggplant, cooked, boiled, drained, without salt": "Eggplant, raw",
  "Okra, cooked, boiled, drained, without salt": "Okra, raw",
  "Cauliflower, cooked, boiled, drained, without salt": "Cauliflower, raw",
  "Squash, summer, zucchini, includes skin, cooked, boiled, drained, without salt": "Squash, summer, zucchini, includes skin, raw",
  "Ginger root, raw": "Spices, ginger, ground",
  "Garlic, raw": "Spices, garlic powder",
  "Bread, pita, whole-wheat": "Bread, whole-wheat, commercially prepared",
  "Egg, whole, cooked, hard-boiled": "Egg, whole, raw, fresh",
  "Nopales, cooked, without salt": CABBAGE,
  "Cabbage, kimchi": CABBAGE,
  "Coriander (cilantro) leaves, raw": CABBAGE,
  "Cabbage, chinese (pak-choi), cooked, boiled, drained, without salt": CABBAGE,
  "Seaweed, wakame, raw": CABBAGE,
};

// --- Fibre fractions ------------------------------------------------------------------

/** Ingredients whose soluble share Foundation Foods measures on a close food. */
const FIBER_LIKE: Record<string, string> = {
  "Oranges, raw, all commercial varieties": "Oranges, raw, navels",
  "Pears, asian, raw": "Pears, raw, bartlett",
  "Figs, raw": "Figs, dried, uncooked",
  "Carrots, raw": "Carrots, frozen, unprepared",
};

/**
 * Approximate soluble share of total fibre by food group, from published
 * fibre-fraction tables: cereals 10-20% (oats near half, from beta-glucan),
 * pulses 20-30%, fruit and vegetables 30-40%, nuts and seeds 10-20% (flax
 * more, from its mucilage). First match wins; vegetables are the default.
 */
const SOLUBLE_SHARE: [RegExp, number][] = [
  [/\boats?\b/i, 0.45],
  [/barley/i, 0.35],
  [/^Seeds, flaxseed/, 0.3],
  [/^(Seeds|Nuts|Peanut)/, 0.15],
  [/^Rice/, 0.1],
  [/^(Wheat|Bread|Bulgur|Couscous|Spelt|Pasta|Noodles|Semolina)/, 0.15],
  [/^(Millet|Sorghum|Corn|Tortillas|Quinoa|Buckwheat|Amaranth)/, 0.12],
  [/^(Beans|Lentils|Chickpea|Mung|Broadbeans|Soy|Tofu|Edamame|Lupins|Cowpeas|Pigeon|Peas, green)/, 0.25],
  [
    /^(Apples|Pears|Oranges|Tangerines|Figs|Guavas|Mangos|Papayas|Bananas|Plantains|Pomegranates|Grapes|Blueberries|Raspberries|Strawberries|Dates|Persimmons|Kiwifruit|Peaches|Melons|Watermelon|Avocados|Lemon|Lime)/,
    0.35,
  ],
];
const DEFAULT_SOLUBLE_SHARE = 0.3;

// --- Fermentable (prebiotic) fibres ---------------------------------------------------

/**
 * Grams per 100 g of the ingredient as listed. Published typical values:
 * - inulin and FOS: the midpoints of the ranges in Van Loo et al. (1995),
 *   Crit Rev Food Sci Nutr 35:525 (onion 1.1-7.5 g, garlic 9-16, leek 3-10,
 *   asparagus 2-3, banana 0.3-0.7, wheat 1-4, barley 0.5-1, rye 4.6-6.6);
 * - GOS (raffinose, stachyose, verbascose): dry pulses 2-6 g, about 1 g in
 *   cooked pulses after soaking and cooking losses, a quarter left in sprouts;
 * - resistant starch: Foundation Foods (cooked beans 1-2 g) and published
 *   values for cooked rice (about 0.6) and cooked green banana or plantain (3-5);
 * - beta-glucan: Foundation Foods (rolled oats 7.5 g, oat and barley flour 4.2,
 *   shiitake 2.9).
 */
type Fermentable = Partial<Pick<ExtraNutrients, "inulin" | "gos" | "resistantStarch" | "betaGlucan">>;
const FERMENTABLE: [RegExp, Fermentable][] = [
  [/^Onions|^Leeks|scallion|spring onion/i, { inulin: 4.3 }],
  [/^Garlic/, { inulin: 12.5 }],
  [/^Asparagus/, { inulin: 2.5 }],
  [/^Bananas/, { inulin: 0.5, resistantStarch: 1 }],
  [/^Plantains/, { inulin: 0.5, resistantStarch: 3.5 }],
  [/^Wheat flour/, { inulin: 2.5, resistantStarch: 1 }],
  [/^Bread/, { inulin: 1.5, resistantStarch: 1 }],
  [/^(Bulgur|Couscous|Pasta|Spelt)/, { inulin: 0.6, resistantStarch: 1 }],
  [/^Barley/, { inulin: 0.75, betaGlucan: 4.2 }],
  [/^Rye/, { inulin: 5.6, betaGlucan: 1.9 }],
  [/Oat flour/i, { betaGlucan: 4.2 }],
  [/^Cereals, oats|^Oats/, { betaGlucan: 7.5, resistantStarch: 1 }],
  [/^Mushrooms, shiitake/, { betaGlucan: 2.9 }],
  [/^Mushrooms/, { betaGlucan: 0.9 }],
  [/^Soy flour/, { gos: 5 }],
  [/^Chickpea flour/, { gos: 3, resistantStarch: 3 }],
  [/^Mung beans, mature seeds, raw/, { gos: 2.5, resistantStarch: 3 }],
  [/^Mung beans, mature seeds, sprouted/, { gos: 0.6 }],
  [/^Soymilk|^Beverages, almond/, { gos: 0.3 }],
  [/^Tofu/, { gos: 0.1 }],
  [/^(Edamame|Soybeans, green)/, { gos: 0.5 }],
  [/^Peas, green/, { gos: 0.6, resistantStarch: 0.5 }],
  [/^(Beans|Lentils|Chickpeas|Mung beans|Broadbeans|Soybeans|Cowpeas|Pigeon|Lupins)/, { gos: 1, resistantStarch: 1.5 }],
  [/^Rice, white/, { resistantStarch: 0.6 }],
  [/^Rice, brown/, { resistantStarch: 0.7 }],
  [/^(Potatoes)/, { resistantStarch: 1 }],
  [/^Sweet potato/, { resistantStarch: 0.5 }],
  [/^Tortillas|^Corn/, { resistantStarch: 1.5 }],
  [/^(Millet|Sorghum|Buckwheat|Quinoa|Noodles)/, { resistantStarch: 0.5 }],
];

// --- Iodine ---------------------------------------------------------------------------

/**
 * Where USDA measures iodine (Foundation Foods): dairy, eggs, fish, seafood.
 * Plant foods hold next to none (Foundation: onions, bananas and soy milk 0,
 * spinach 6 µg), so unlisted plants count as 0; so does meat, which USDA
 * doesn't measure (typically under 10 µg). US dairy iodine comes partly from
 * feed and sanitisers, so Indian milk may hold less: an estimate.
 */
const IODINE_LIKE: [RegExp, string | number][] = [
  [/^Egg, white/, "Egg, white, raw, frozen, pasteurized"],
  [/^Egg/, "Eggs, Grade A, Large, egg whole"],
  [/^Milk,/, "Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D"],
  [/^Buttermilk/, "Buttermilk, low fat"],
  [/^Yogurt, Greek/, "Yogurt, Greek, plain, whole milk"],
  [/^Yogurt/, "Yogurt, plain, whole milk"],
  [/feta/, "Cheese, feta, whole milk, crumbled"],
  [/queso blanco|queso fresco/i, "Cheese, queso fresco, solid"],
  [/mozzarella/, "Cheese, oaxaca, solid"],
  [/^Cheese|^Paneer|cottage/i, "Cottage cheese, full fat, large or small curd"],
  [/salmon/i, "Fish, salmon, Atlantic, farm raised, raw"],
  [/tuna/i, "Fish, tuna, light, canned in water, drained solids"],
  [/tilapia|catfish|carp|rohu/i, "Fish, tilapia, farm raised, raw"],
  // Marine fish without a measured relative: wild salmon, the lower marine value USDA has.
  [/^Fish/, "Fish, salmon, sockeye, wild caught, raw"],
  [/shrimp|prawn/i, "Crustaceans, shrimp, farm raised, raw"],
  // Standard Tables of Food Composition in Japan (2020): wakame, raw, 1600 µg.
  [/^Seaweed, wakame/, 1600],
  [/^Spinach/, "Spinach, mature"],
];

// --- Assembly -------------------------------------------------------------------------

/** The extras of 100 g of an ingredient (see the module comment for the order of sources). */
export function extrasOf(food: SrFood, sr: Map<string, SrFood>, foundation: Map<string, SrFood>): ExtraNutrients {
  const d = food.description;
  const fdn = foundation.get(d.replace(/ \(Includes foods for USDA's Food Distribution Program\)$/, ""));
  const measured = (key: ExtraKey): number | undefined => food.extra[key] ?? fdn?.extra[key];
  const out: ExtraNutrients = {
    sucrose: 0, glucose: 0, fructose: 0, lactose: 0, maltose: 0, galactose: 0,
    solubleFiber: 0, insolubleFiber: 0, inulin: 0, gos: 0, resistantStarch: 0, betaGlucan: 0, iodine: 0,
  };

  // Sugars: own breakdown, else a relative's proportions of this food's own total.
  const total = food.nutrients.sugar ?? 0;
  if (SUGARS.some((k) => measured(k) !== undefined)) {
    for (const k of SUGARS) out[k] = measured(k) ?? 0;
  } else if (total > 0 && SUGAR_LIKE[d]) {
    const like = sr.get(SUGAR_LIKE[d]) ?? foundation.get(SUGAR_LIKE[d]);
    if (!like) throw new Error(`SUGAR_LIKE: no USDA food "${SUGAR_LIKE[d]}"`);
    const parts = SUGARS.map((k) => like.extra[k] ?? 0);
    const sum = parts.reduce((a, b) => a + b, 0);
    if (sum > 0) SUGARS.forEach((k, i) => (out[k] = (total * parts[i]) / sum));
  }

  // Fibre: measured fractions, else a measured relative's share, else the food group's.
  const fiber = food.nutrients.fiber ?? 0;
  const soluble = measured("solubleFiber");
  const insoluble = measured("insolubleFiber");
  let share: number;
  if (soluble !== undefined && insoluble !== undefined && soluble + insoluble > 0) {
    share = soluble / (soluble + insoluble);
  } else {
    const like = FIBER_LIKE[d] ? foundation.get(FIBER_LIKE[d]) : undefined;
    const s = like?.extra.solubleFiber;
    const i = like?.extra.insolubleFiber;
    share = s !== undefined && i !== undefined && s + i > 0 ? s / (s + i) : (SOLUBLE_SHARE.find(([re]) => re.test(d))?.[1] ?? DEFAULT_SOLUBLE_SHARE);
  }
  out.solubleFiber = fiber * share;
  out.insolubleFiber = fiber - out.solubleFiber;

  // Fermentable fibres: measured where USDA has them, else the published value.
  const typical = FERMENTABLE.find(([re]) => re.test(d))?.[1] ?? {};
  const rfo = (food.extra.raffinose ?? 0) + (food.extra.stachyose ?? 0) + (food.extra.verbascose ?? 0);
  out.inulin = measured("inulin") ?? typical.inulin ?? 0;
  out.gos = rfo > 0 ? rfo : (typical.gos ?? 0);
  out.resistantStarch = measured("resistantStarch") ?? typical.resistantStarch ?? 0;
  out.betaGlucan = measured("betaGlucan") ?? typical.betaGlucan ?? 0;

  // Iodine: measured, else a measured relative, else 0.
  const own = measured("iodine");
  if (own !== undefined) out.iodine = own;
  else {
    const rule = IODINE_LIKE.find(([re]) => re.test(d))?.[1];
    if (typeof rule === "number") out.iodine = rule;
    else if (rule) {
      const like = foundation.get(rule);
      if (!like) throw new Error(`IODINE_LIKE: no Foundation food "${rule}"`);
      out.iodine = like.extra.iodine ?? 0;
    }
  }
  return out;
}
