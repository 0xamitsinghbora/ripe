import type { MealRecipe, MealRecipeRequest } from "../../../shared/api";
import type { Ai } from "../ai/model";
import { mealRecipePrompt } from "../ai/prompts";
import { ApiError } from "../http";

const LANGUAGE_NAMES: Record<string, string> = {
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

/** Bump when the prompt or the recipe's shape changes, so old cached recipes are left behind. */
const RECIPE_VERSION = 1;

/**
 * The cache key for a recipe: the same foods at about the same portions, diet,
 * allergies, kitchen and language get the same recipe, whichever user asks. Grams are
 * rounded to 10 g so a plan scaled by a few grams still hits.
 */
export function mealRecipeCacheKey(request: MealRecipeRequest): string {
  const foods = request.meal.foods
    .map((f) => `${f.name.trim().toLowerCase()}:${Math.round(f.grams / 10) * 10}`)
    .sort()
    .join("|");
  const allergies = [...request.allergies].map((a) => a.trim().toLowerCase()).sort().join(",");
  const kitchen = request.appliances?.length ? [...new Set(request.appliances)].sort().join(",") : "home";
  return `recipe:v${RECIPE_VERSION}:${languageOf(request)}:${request.dietaryPreference}:${allergies}:${kitchen}:${foods}`;
}

function languageOf(request: MealRecipeRequest): string {
  const code = request.language.toLowerCase().split(/[-_]/)[0] ?? "en";
  return LANGUAGE_NAMES[code] ? code : "en";
}

/** Asks the model how to cook a planned meal. Throws `ai_unavailable` when it can't give a usable recipe. */
export async function generateMealRecipe(ai: Ai, request: MealRecipeRequest): Promise<MealRecipe> {
  const reply = await ai.json(
    mealRecipePrompt({
      name: request.meal.name,
      mealType: request.meal.mealType,
      foods: request.meal.foods,
      dietaryPreference: request.dietaryPreference,
      allergies: request.allergies,
      appliances: request.appliances,
      languageName: LANGUAGE_NAMES[languageOf(request)] ?? "English",
    }),
    { timeoutMs: 45_000 }
  );
  const recipe = normalizeRecipe(reply);
  if (!recipe) throw new ApiError("ai_unavailable", "Couldn't write a recipe for this meal");
  return recipe;
}

/** The model's reply as a recipe, or null when it has no steps to follow. */
export function normalizeRecipe(reply: unknown): MealRecipe | null {
  if (!reply || typeof reply !== "object") return null;
  const r = reply as Record<string, unknown>;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const strings = (v: unknown, limit: number, max: number) =>
    Array.isArray(v) ? v.map((s) => text(s, max)).filter(Boolean).slice(0, limit) : [];
  const minutes = (v: unknown) => {
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), 600) : 0;
  };

  const ingredients = Array.isArray(r.ingredients)
    ? r.ingredients
        .map((i) => {
          if (typeof i === "string") return { name: text(i, 120), amount: "" };
          const o = (i ?? {}) as Record<string, unknown>;
          return { name: text(o.name, 120), amount: text(o.amount, 40) };
        })
        .filter((i) => i.name)
        .slice(0, 30)
    : [];
  const steps = strings(r.steps, 12, 500);
  if (steps.length === 0) return null;

  return {
    prepMinutes: minutes(r.prepMinutes),
    cookMinutes: minutes(r.cookMinutes),
    ingredients,
    steps,
    tips: strings(r.tips, 3, 300),
  };
}
