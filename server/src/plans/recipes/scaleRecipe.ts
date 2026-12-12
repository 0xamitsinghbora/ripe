/**
 * Recipes as stored: written once, for the portions of whoever asked first,
 * with every amount a number tied to the food it is for. Serving scales those
 * amounts to the asker's portions, so the steps (which never repeat an amount)
 * stay right at any size.
 */
import type {
  MealRecipe,
  RecipeBatchPrepNotes,
  RecipeCatalogSource,
  RecipeScalingType,
} from "../../../../shared/api";
import { ALLERGENS, isAllergen, type Allergen, type RecipeFood } from "./recipeKey";

/** How an amount is rounded: grams and ml to 1, 5 or 10; spoons and cups to quarters; pieces to halves. */
export type UnitKind = "metric" | "spoon" | "count";

export type StoredIngredient = {
  name: string;
  /** null: no number ("to taste", "a pinch"); `unit` then says it all. */
  quantity: number | null;
  unit: string;
  kind: UnitKind;
  /** Index into the cached recipe's `foods`; null: shared by the whole meal (scaled by its total weight). */
  food: number | null;
  allergens: Allergen[];
  /** Verified nutrition food ID (`ifct_*`, `indb_*`, `fdc_*`) (ISS-082). */
  foodId?: string;
  scalingType?: RecipeScalingType;
  householdUnit?: string;
  role?: string;
};

export type StoredRecipe = {
  prepMinutes: number;
  cookMinutes: number;
  ingredients: StoredIngredient[];
  steps: string[];
  tips: string[];
  batchPrepNotes?: RecipeBatchPrepNotes;
  source?: RecipeCatalogSource;
};

/** A recipe in the cache or the prebuilt library, with the portions it was written for. */
export type CachedRecipe = { foods: RecipeFood[]; recipe: StoredRecipe };

/** A recipe's words in another language, item for item. */
export type RecipeTranslation = {
  ingredients: { name: string; unit: string }[];
  steps: string[];
  tips: string[];
};

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const strings = (v: unknown, limit: number, max: number) =>
  Array.isArray(v) ? v.map((s) => text(s, max)).filter(Boolean).slice(0, limit) : [];
const minutes = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), 600) : 0;
};

const VULGAR: Record<string, number> = { "¼": 0.25, "½": 0.5, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };

/** "60", "1/2", "1 1/2", "1½", "0.5" as a number; null when it isn't one. */
export function parseQuantity(raw: string): number | null {
  const s = raw.trim();
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(s);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = /^(\d+)\/(\d+)$/.exec(s);
  if (fraction) return Number(fraction[2]) ? Number(fraction[1]) / Number(fraction[2]) : null;
  const vulgar = /^(\d*)\s*([¼½¾⅓⅔])$/.exec(s);
  if (vulgar) return Number(vulgar[1] || 0) + VULGAR[vulgar[2]];
  const n = Number(s);
  return s && Number.isFinite(n) ? n : null;
}

/** "60 g" or "1 1/2 tsp" split into a number and a unit; no leading number keeps it all as the unit. */
function splitAmount(amount: string): { quantity: number | null; unit: string } {
  const m = /^\s*(\d+\s+\d+\/\d+|\d+\/\d+|\d*\s*[¼½¾⅓⅔]|\d+(?:\.\d+)?)\s*(.*)$/.exec(amount);
  if (!m) return { quantity: null, unit: amount.trim() };
  return { quantity: parseQuantity(m[1]), unit: m[2].trim() };
}

const METRIC = new Set(["g", "gm", "gms", "gram", "grams", "ml"]);
const SPOON = new Set(["tsp", "teaspoon", "teaspoons", "tbsp", "tablespoon", "tablespoons", "cup", "cups"]);

/** The unit's rounding kind, with kilograms and litres turned into grams and millilitres. */
function unitOf(quantity: number | null, unit: string): { quantity: number | null; unit: string; kind: UnitKind } {
  const u = unit.trim().toLowerCase().replace(/\.$/, "");
  if (quantity !== null && (u === "kg" || u === "kgs")) return { quantity: quantity * 1000, unit: "g", kind: "metric" };
  if (quantity !== null && (u === "l" || u === "litre" || u === "liter" || u === "litres" || u === "liters"))
    return { quantity: quantity * 1000, unit: "ml", kind: "metric" };
  if (METRIC.has(u)) return { quantity, unit: u === "ml" ? "ml" : "g", kind: "metric" };
  if (SPOON.has(u)) return { quantity, unit: unit.trim(), kind: "spoon" };
  return { quantity, unit: unit.trim(), kind: "count" };
}

const SUBLINEAR_INGREDIENT =
  /\b(oil|ghee|butter|salt|masala|powder|jeera|cumin|turmeric|haldi|chilli|mirch|garam|ginger|garlic|hing|mustard|rai|cardamom|elaichi|cinnamon|dalchini|pepper|coriander|dhaniya|curry leaves?|kasuri)\b/i;
const DISCRETE_UNITS = new Set(["piece", "pieces", "pc", "pcs", "egg", "eggs", "roti", "rotis", "chapati", "chapatis", "clove", "cloves", "bay leaf", "leaf", "leaves", "sprig", "sprigs"]);
const VALID_SCALING = new Set<RecipeScalingType>(["linear", "discrete", "sublinear"]);

/** Infers scaling behavior from ingredient role/unit when omitted (ISS-082). */
export function inferScalingType(name: string, kind: UnitKind, unit: string): RecipeScalingType {
  const lowerUnit = unit.trim().toLowerCase();
  if (SUBLINEAR_INGREDIENT.test(name) || kind === "spoon") return "sublinear";
  if (kind === "count" || DISCRETE_UNITS.has(lowerUnit)) return "discrete";
  return "linear";
}

/**
 * Scales a base quantity using linear, discrete (0.5-unit snap), or sublinear
 * `1 + 0.5 * (multiplier - 1)` curves for oils/spices/aromatics (ISS-082).
 */
export function scaleIngredientQuantity(
  baseQuantity: number,
  rawMultiplier: number,
  scalingType: RecipeScalingType = "linear",
): number {
  const multiplier = clampRatio(rawMultiplier);
  if (scalingType === "sublinear") {
    const sublinearFactor = Math.max(0.25, 1 + 0.5 * (multiplier - 1));
    return baseQuantity * sublinearFactor;
  }
  if (scalingType === "discrete") {
    const scaled = baseQuantity * multiplier;
    return scaled > 0 ? Math.max(0.5, Math.round(scaled * 2) / 2) : 0;
  }
  return baseQuantity * multiplier;
}

/** Links stored recipe ingredients to verified food IDs deterministically (ISS-082). */
export function linkRecipeFoodIds(
  recipe: StoredRecipe,
  resolveFoodId: (name: string) => string | null,
): StoredRecipe {
  const ingredients = recipe.ingredients.map((item) => {
    const foodId = item.foodId ?? resolveFoodId(item.name) ?? undefined;
    return foodId ? { ...item, foodId } : item;
  });
  return { ...recipe, ingredients };
}

function normalizeBatchPrepNotes(raw: unknown): RecipeBatchPrepNotes | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const storeSeparately = strings(o.storeSeparately ?? o.store_separately, 8, 80);
  const fridgeLifeRaw = Number(o.fridgeLifeDays ?? o.fridge_life_days);
  const fridgeLifeDays = Number.isFinite(fridgeLifeRaw) ? Math.max(1, Math.min(14, Math.round(fridgeLifeRaw))) : 3;
  const reheatMethod = text(o.reheatMethod ?? o.reheat_method, 160);
  if (!reheatMethod && storeSeparately.length === 0) return undefined;
  return {
    storeSeparately,
    fridgeLifeDays,
    reheatMethod: reheatMethod || "Reheat covered on low flame with 1-2 tbsp water.",
  };
}

/**
 * The model's reply as a recipe to store, or null when it has no steps to
 * follow. `foodCount` is how many foods the prompt listed: an ingredient's
 * `food` is that list's 1-based number, 0 or missing for the whole meal.
 */
export function normalizeRecipeReply(reply: unknown, foodCount: number): StoredRecipe | null {
  if (!reply || typeof reply !== "object") return null;
  const r = reply as Record<string, unknown>;

  const ingredients: StoredIngredient[] = Array.isArray(r.ingredients)
    ? r.ingredients
        .map((raw): StoredIngredient => {
          if (typeof raw === "string") {
            return {
              name: text(raw, 120),
              quantity: null,
              unit: "",
              kind: "count",
              food: null,
              allergens: [],
              scalingType: "discrete",
            };
          }
          const o = (raw ?? {}) as Record<string, unknown>;
          let quantity: number | null =
            typeof o.quantity === "number" ? o.quantity : typeof o.quantity === "string" ? parseQuantity(o.quantity) : null;
          let unit = text(o.unit, 40);
          if (quantity === null && !unit && typeof o.amount === "string") ({ quantity, unit } = splitAmount(text(o.amount, 40)));
          if (quantity !== null && !(Number.isFinite(quantity) && quantity > 0)) quantity = null;
          const sized = unitOf(quantity, unit);
          const name = text(o.name, 120);
          const food = typeof o.food === "number" && Number.isInteger(o.food) && o.food >= 1 && o.food <= foodCount ? o.food - 1 : null;
          const allergens = Array.isArray(o.allergens)
            ? [...new Set(o.allergens.map((a) => text(a, 20).toLowerCase()).filter(isAllergen))]
            : [];
          const foodId = text(o.foodId ?? o.food_id, 80) || undefined;
          const rawScaling = text(o.scalingType ?? o.scaling_type, 20).toLowerCase() as RecipeScalingType;
          const scalingType = VALID_SCALING.has(rawScaling)
            ? rawScaling
            : sized.quantity === null
              ? "sublinear"
              : inferScalingType(name, sized.kind, sized.unit);
          const householdUnit = text(o.householdUnit ?? o.household_unit, 60) || undefined;
          const role = text(o.role, 30) || undefined;
          return {
            name,
            ...sized,
            food,
            allergens,
            scalingType,
            ...(foodId ? { foodId } : {}),
            ...(householdUnit ? { householdUnit } : {}),
            ...(role ? { role } : {}),
          };
        })
        .filter((i) => i.name)
        .slice(0, 30)
    : [];
  const steps = strings(r.steps, 12, 500);
  if (steps.length === 0) return null;

  const batchPrepNotes = normalizeBatchPrepNotes(r.batchPrepNotes ?? r.batch_prep_notes);
  return {
    prepMinutes: minutes(r.prepMinutes),
    cookMinutes: minutes(r.cookMinutes),
    ingredients,
    steps,
    tips: strings(r.tips, 3, 300),
    ...(batchPrepNotes ? { batchPrepNotes } : {}),
  };
}

/** The model's translation, or null unless it has every item the recipe has. */
export function normalizeTranslation(reply: unknown, recipe: StoredRecipe): RecipeTranslation | null {
  if (!reply || typeof reply !== "object") return null;
  const r = reply as Record<string, unknown>;
  if (!Array.isArray(r.ingredients) || !Array.isArray(r.steps)) return null;
  if (r.ingredients.length !== recipe.ingredients.length || r.steps.length !== recipe.steps.length) return null;
  const tips = Array.isArray(r.tips) ? r.tips : [];
  if (tips.length !== recipe.tips.length) return null;

  const ingredients = r.ingredients.map((raw, i) => {
    const o = (raw ?? {}) as Record<string, unknown>;
    const original = recipe.ingredients[i];
    return { name: text(o.name, 120) || original.name, unit: original.unit ? text(o.unit, 40) || original.unit : "" };
  });
  const steps = r.steps.map((s) => text(s, 500));
  const tipTexts = tips.map((s) => text(s, 300));
  if (steps.some((s) => !s) || tipTexts.some((s) => !s)) return null;
  return { ingredients, steps, tips: tipTexts };
}

/** Words that give an allergen away in an ingredient's name, as a backstop to the model's tags. */
const ALLERGEN_WORDS: Record<Allergen, string[]> = {
  dairy: ["milk", "ghee", "butter", "buttermilk", "curd", "dahi", "paneer", "cream", "cheese", "yogurt", "yoghurt", "khoa", "khoya", "malai", "chaas", "lassi"],
  gluten: ["wheat", "atta", "maida", "sooji", "suji", "semolina", "rava", "barley", "bread", "hing", "asafoetida", "dalia", "seviyan", "vermicelli"],
  peanut: ["peanut", "groundnut", "moongphali"],
  tree_nut: ["cashew", "almond", "walnut", "pistachio", "kaju", "badam", "hazelnut", "pecan", "chironji"],
  egg: ["egg", "anda"],
  soy: ["soy", "soya", "tofu", "soybean"],
  sesame: ["sesame", "til", "tahini", "gingelly"],
  mustard: ["mustard", "rai", "sarson"],
  fish: ["fish", "anchovy", "machli"],
  shellfish: ["prawn", "shrimp", "crab", "lobster", "jhinga"],
  coconut: ["coconut", "nariyal", "copra"],
};

const wordPattern = (word: string) => new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(s|es)?\\b`, "i");
const ALLERGEN_PATTERNS = Object.fromEntries(
  ALLERGENS.map((a) => [a, ALLERGEN_WORDS[a].map(wordPattern)])
) as Record<Allergen, RegExp[]>;

/** The user's allergies (as from `recipeAllergies`) that the recipe contains. */
export function allergyConflicts(recipe: StoredRecipe, allergies: readonly string[]): string[] {
  return allergies.filter((term) => {
    const patterns = isAllergen(term) ? ALLERGEN_PATTERNS[term] : [wordPattern(term)];
    return recipe.ingredients.some(
      (i) => (isAllergen(term) && i.allergens.includes(term)) || patterns.some((p) => p.test(i.name))
    );
  });
}

const clampRatio = (r: number) => Math.min(4, Math.max(0.25, r));

function quarters(n: number): string {
  const whole = Math.floor(n);
  const frac = ["", "¼", "½", "¾"][Math.round((n - whole) * 4)];
  return whole > 0 ? `${whole}${frac}` : frac || "0";
}

/** A scaled amount, rounded the way a cook measures. */
export function formatAmount(quantity: number | null, unit: string, kind: UnitKind): string {
  if (quantity === null) return unit;
  let shown: string;
  if (kind === "metric") {
    const step = quantity < 10 ? 1 : quantity < 100 ? 5 : 10;
    shown = String(Math.max(step, Math.round(quantity / step) * step));
  } else if (kind === "spoon") {
    shown = quarters(Math.max(0.25, Math.round(quantity * 4) / 4));
  } else {
    shown = quantity < 1.75 ? quarters(Math.max(0.5, Math.round(quantity * 2) / 2)) : String(Math.round(quantity));
  }
  return unit ? `${shown} ${unit}` : shown;
}

/**
 * The cached recipe for `foods` (the asker's portions), in the translation's
 * words when there is one. Each ingredient scales with its food; shared ones
 * (salt, the tadka) with the meal's total weight.
 */
export function serveRecipe(cached: CachedRecipe, foods: readonly RecipeFood[], translation?: RecipeTranslation): MealRecipe {
  const asked = new Map(foods.map((f) => [f.name, f.grams]));
  const portion = (f: RecipeFood) => asked.get(f.name) ?? f.grams;
  const ratios = cached.foods.map((f) => (f.grams > 0 ? clampRatio(portion(f) / f.grams) : 1));
  const baseTotal = cached.foods.reduce((sum, f) => sum + f.grams, 0);
  const askedTotal = cached.foods.reduce((sum, f) => sum + portion(f), 0);
  const shared = baseTotal > 0 ? clampRatio(askedTotal / baseTotal) : 1;

  const { recipe } = cached;
  return {
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    ingredients: recipe.ingredients.map((ingredient, i) => {
      const words = translation?.ingredients[i];
      const ratio = ingredient.food === null ? shared : (ratios[ingredient.food] ?? shared);
      const scalingType = ingredient.scalingType ?? inferScalingType(ingredient.name, ingredient.kind, ingredient.unit);
      const quantity =
        ingredient.quantity === null ? null : scaleIngredientQuantity(ingredient.quantity, ratio, scalingType);
      return {
        name: words?.name ?? ingredient.name,
        amount: formatAmount(quantity, words?.unit ?? ingredient.unit, ingredient.kind),
        ...(ingredient.foodId ? { foodId: ingredient.foodId } : {}),
        ...(ingredient.scalingType ? { scalingType: ingredient.scalingType } : {}),
        ...(ingredient.householdUnit ? { householdUnit: ingredient.householdUnit } : {}),
        ...(ingredient.role ? { role: ingredient.role } : {}),
      };
    }),
    steps: translation?.steps ?? recipe.steps,
    tips: translation?.tips ?? recipe.tips,
    ...(recipe.batchPrepNotes ? { batchPrepNotes: recipe.batchPrepNotes } : {}),
    ...(recipe.source ? { source: recipe.source } : {}),
  };
}
