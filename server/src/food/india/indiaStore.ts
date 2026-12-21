/**
 * The Indian food database (IFCT 2017 foods, INDB recipes) and its
 * deterministic name matcher. Meal logging tries it before USDA: the same
 * name always resolves to the same food, and nothing here is estimated by a
 * model.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Food } from "../../../../shared/domain";
import { INDIA_ALIASES } from "./aliases";
import { nameVariants, RAW_WORDS, tokens } from "./names";
import type { IndiaFood, IndiaFoodDatabase } from "./types";

/**
 * Words naming how a dish is served rather than what it is: a query may carry
 * them when the database name doesn't ("chole masala" is INDB's chickpea curry).
 * A query with one is asking for a cooked dish, never a raw ingredient.
 */
const SOFT = new Set(["masala", "curry", "gravy", "sabzi", "tadka", "dish", "recipe", "sukha", "cooked", "boiled"]);

/**
 * Words naming a different kind of dish. A name carrying one the query doesn't
 * is another dish made with the same thing: "lauki sabzi" isn't lauki raita,
 * "cucumber" isn't a cucumber sandwich.
 */
const DISH_FORMS = new Set([
  "raita", "soup", "consomme", "stock", "yakhni", "burfi", "pickle", "pickled", "achaar", "sandwich", "cake", "cookie",
  "biscuit", "pakora", "paratha", "chutney", "pulao", "kofta", "souffle", "mousse", "pie", "jam", "jelly", "squash",
  "milkshake", "pudding", "tart", "cutlet", "samosa", "roll", "dip", "dressing", "sauce", "powder", "chip", "murabba",
  "candy", "sorbet", "smoothie", "gateau", "flan", "custard", "kheer", "halwa", "ladoo", "pancake", "chop", "kebab",
  "sharbat", "juice", "shake", "lemonade",
]);
const OTHER_FORM_PENALTY = 0.3;

/** Below this, a match isn't trusted and USDA is tried instead. */
const MIN_SCORE = 0.6;

type IndiaMatch = { food: IndiaFood; score: number };

/** Where a reviewed alias points: a food here, or a USDA row. */
type AliasTarget = { kind: "india"; food: IndiaFood } | { kind: "fdc"; fdcId: number };

type Indexed = { food: IndiaFood; variants: string[][]; local: string[]; length: number };

export type IndiaStore = {
  size: number;
  get(id: string): IndiaFood | undefined;
  /** The reviewed alias for a name (aliases.ts), if there is one. */
  alias(query: string): AliasTarget | undefined;
  /** Best food for a name by its words, or null when nothing matches well enough. */
  match(query: string): IndiaMatch | null;
  /** Foods a photo can show (dishes and ready-to-eat foods, not raw grain or meat). */
  photoCandidates(): IndiaFood[];
  /** Every alias pointing at USDA, for the server to check at startup. */
  fdcAliasIds(): number[];
};

const MUSHROOM_NAME = /\bmushroom/i;
const IU_PER_GRAM_VITAMIN_D = 40e6;

/**
 * Strips spurious IFCT 2017 plant/spice Vitamin D2 (ergocalciferol) artifacts
 * (e.g. curry leaves 4,680 IU/100g, sambar 132 IU/100g, idli 34 IU/100g) while
 * keeping real mushroom D2 and animal D3 (cholecalciferol).
 */
function sanitizeIndiaVitD(food: IndiaFood): IndiaFood["nutrients"] {
  const n = food.nutrients;
  if (!n.vitaminD2Ergocalciferol || MUSHROOM_NAME.test(food.name)) return n;
  const d3 = n.vitaminD3Cholecalciferol ?? 0;
  return {
    ...n,
    vitaminD2Ergocalciferol: 0,
    vitaminDD2D3: d3,
    vitaminDD2D3InternationalUnits: d3 > 0 ? d3 * IU_PER_GRAM_VITAMIN_D : 0,
  };
}

/** A database food as a `Food`, which builds a meal item like any FDC food. */
export function indiaFoodToFood(food: IndiaFood): Food {
  const n = sanitizeIndiaVitD(food);
  return {
    identity: { source: food.source, id: food.id },
    name: food.name,
    macroNutrients: {
      protein: n.protein ?? 0,
      fat: n.totalLipidFat ?? 0,
      carbs: n.carbohydrateByDifference ?? 0,
    },
    nutrients: n,
  };
}

function createIndiaStore(db: IndiaFoodDatabase, aliasTable: Record<string, string> = INDIA_ALIASES): IndiaStore {
  const byId = new Map(db.foods.map((f) => [f.id, f]));
  const indexed: Indexed[] = db.foods.map((food) => ({
    food,
    variants: nameVariants(food.name)
      .map(tokens)
      .filter((t) => t.length > 0),
    // Regional names only count as the whole name: IFCT's Bengali "chhana" for
    // paneer must not catch "chole".
    local: (food.localNames ?? []).map((n) => tokens(n).join(" ")).filter(Boolean),
    length: tokens(food.name).length,
  }));

  const aliases = new Map<string, AliasTarget>();
  for (const [alias, target] of Object.entries(aliasTable)) {
    const key = tokens(alias).join(" ");
    if (target.startsWith("fdc:")) {
      aliases.set(key, { kind: "fdc", fdcId: Number(target.slice(4)) });
      continue;
    }
    const food = byId.get(target);
    if (!food) throw new Error(`India alias "${alias}" points at unknown food ${target}`);
    aliases.set(key, { kind: "india", food });
  }

  /** How well a query's tokens fit one name variant: 1 is the same name. */
  function score(query: string[], variant: string[]): number {
    const hard = query.filter((t) => !SOFT.has(t));
    if (hard.length === 0 || !hard.every((t) => variant.includes(t))) return 0;
    const matched = query.filter((t) => variant.includes(t)).length;
    const otherForm = variant.some((t) => DISH_FORMS.has(t) && !query.includes(t));
    // Every hard word is in the name; reward covering the name and the soft words too.
    return 0.55 + 0.3 * (matched / variant.length) + 0.15 * (matched / query.length) - (otherForm ? OTHER_FORM_PENALTY : 0);
  }

  return {
    size: db.foods.length,

    get: (id) => byId.get(id),

    alias: (query) => aliases.get(tokens(query).join(" ")),

    match(query) {
      const q = tokens(query);
      if (q.length === 0) return null;
      const rawIntent = q.some((t) => RAW_WORDS.has(t));
      const wantsDish = q.some((t) => SOFT.has(t));

      let best: { entry: Indexed; score: number } | null = null;
      for (const entry of indexed) {
        if (entry.food.raw && !rawIntent) continue;
        if (wantsDish && entry.food.kind === "ingredient") continue;
        let s = 0;
        for (const v of entry.variants) s = Math.max(s, score(q, v));
        if (s <= 0) continue;
        // A cooked dish beats a raw ingredient of the same name unless raw was asked for.
        if (entry.food.kind === "ingredient" && !rawIntent) s -= 0.02;
        if (!best || s > best.score || (s === best.score && tieBreak(entry, best.entry) < 0)) {
          best = { entry, score: s };
        }
      }
      if (best && best.score >= MIN_SCORE) {
        return { food: best.entry.food, score: Math.round(best.score * 100) / 100 };
      }

      const joined = q.join(" ");
      const local = indexed
        .filter((e) => e.local.includes(joined) && (!e.food.raw || rawIntent))
        .sort(tieBreak);
      return local.length > 0 ? { food: local[0].food, score: 0.9 } : null;
    },

    photoCandidates: () => db.foods.filter((f) => !f.raw),

    fdcAliasIds: () => [...aliases.values()].flatMap((t) => (t.kind === "fdc" ? [t.fdcId] : [])),
  };
}

/** Shorter names first (closest to what was asked), then id, so ties never depend on file order. */
function tieBreak(a: Indexed, b: Indexed): number {
  return a.length - b.length || (a.food.id < b.food.id ? -1 : a.food.id > b.food.id ? 1 : 0);
}

export async function loadIndiaStore(directory: string): Promise<IndiaStore> {
  let text: string;
  try {
    text = await readFile(path.join(directory, "india-foods.json"), "utf8");
  } catch {
    throw new Error(`No Indian food database in ${directory}. Run "npm run india-foods:build" in server/.`);
  }
  const db = JSON.parse(text) as Omit<IndiaFoodDatabase, "formatVersion"> & { formatVersion: number };
  if (db.formatVersion !== 1) throw new Error(`Unsupported india-foods.json format ${String(db.formatVersion)}`);
  return createIndiaStore(db as IndiaFoodDatabase);
}
