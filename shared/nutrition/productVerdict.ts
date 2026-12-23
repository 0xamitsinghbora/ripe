import type { BarcodeProduct } from "../barcode";
import type { Goal, LifestyleCondition } from "../domain";
import { round1 } from "../math";
import type { NutritionLabel } from "../nutritionLabel";
import {
  allergyLabel,
  ingredientConflicts,
  needsIngredientCheck,
  type DietaryPreference,
} from "./ingredientConflicts";

/** What a pack tells us, per 100 g (or 100 ml for a drink). */
export type ProductFacts = {
  name: string;
  liquid?: boolean;
  per100g: NutritionLabel["per100g"];
  ingredientsText?: string;
};

export type VerdictProfile = {
  goal?: Goal;
  conditions?: LifestyleCondition[];
  diet?: DietaryPreference;
  allergies?: string[];
};

export type VerdictLevel = "good" | "okay" | "limit" | "avoid";

/** What a swap should fix. */
export type VerdictConcern =
  | "sugar"
  | "salt"
  | "saturatedFat"
  | "transFat"
  | "calories"
  | "refinedCarbs"
  | "diet"
  | "allergy";

export type VerdictReason = {
  /** `plus` speaks for it, `minus` against, `note` is neither. */
  kind: "plus" | "minus" | "note";
  text: string;
};

export type ProductVerdict = {
  level: VerdictLevel;
  /** 1–100, the same score every food in the app gets. */
  healthScore: number;
  /** Against first, then for, then notes. */
  reasons: VerdictReason[];
  concerns: VerdictConcern[];
};

/** Facts from an Open Food Facts product (its sodium is in grams). */
export function productFactsFromBarcode(product: BarcodeProduct): ProductFacts {
  const n = product.nutrients;
  const optional = (key: keyof NutritionLabel["per100g"], value: number | undefined) =>
    value !== undefined ? { [key]: round1(value) } : {};
  return {
    name: product.fullName,
    ...(/\bml\b|\bl\b|litre|liter/i.test(product.servingSize ?? "") ? { liquid: true } : {}),
    ...(product.ingredientsText ? { ingredientsText: product.ingredientsText } : {}),
    per100g: {
      kcal: Math.round(product.caloriesPer100g),
      protein: round1(product.macrosPer100g.protein),
      carbs: round1(product.macrosPer100g.carbs),
      fat: round1(product.macrosPer100g.fat),
      ...optional("sugar", n.sugarsTotal ?? n.totalSugars),
      ...optional("fiber", n.fiberTotalDietary),
      ...optional("saturatedFat", n.fattyAcidsTotalSaturated),
      ...optional("transFat", n.fattyAcidsTotalTrans),
      ...optional("sodiumMg", n.sodiumNa !== undefined ? n.sodiumNa * 1000 : undefined),
    },
  };
}

/** Facts from a nutrition table read off the pack. */
export function productFactsFromLabel(label: NutritionLabel, name: string): ProductFacts {
  return { name, per100g: label.per100g, ...(label.liquid ? { liquid: true } : {}) };
}

function listWords(words: string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words.at(-1) ?? ""}`;
}

const DIET_NAMES: Record<DietaryPreference, string> = {
  none: "",
  vegetarian: "vegetarian",
  eggetarian: "eggetarian",
  vegan: "vegan",
  jain: "Jain",
};

/**
 * Evaluates diet, allergy, and "may contain" ingredient conflicts for a product
 * and returns verdict reasons + concerns. Shared by the server verdict engine
 * and the offline safety check.
 */
export function evaluateIngredientConflicts(
  facts: Pick<ProductFacts, "ingredientsText">,
  profile: Pick<VerdictProfile, "diet" | "allergies">,
): { concerns: VerdictConcern[]; minus: VerdictReason[]; notes: VerdictReason[] } {
  const allergies = profile.allergies ?? [];
  const concerns: VerdictConcern[] = [];
  const minus: VerdictReason[] = [];
  const notes: VerdictReason[] = [];

  if (needsIngredientCheck(profile.diet, allergies)) {
    if (facts.ingredientsText?.trim()) {
      const found = ingredientConflicts(facts.ingredientsText, profile.diet, allergies);
      if (found.diet.length > 0 && profile.diet) {
        concerns.push("diet");
        minus.push({ kind: "minus", text: `Not ${DIET_NAMES[profile.diet]}: contains ${listWords(found.diet)}.` });
      }
      for (const hit of found.allergies) {
        concerns.push("allergy");
        minus.push({ kind: "minus", text: `Contains ${listWords(hit.found)}, and you avoid ${allergyLabel(hit.allergy)}.` });
      }
      for (const trace of found.traces) {
        notes.push({ kind: "note", text: `May contain traces of ${allergyLabel(trace)}.` });
      }
    } else {
      notes.push({ kind: "note", text: "No ingredient list here, so check the pack for anything you avoid." });
    }
  }

  return { concerns, minus, notes };
}

/**
 * Minimal offline safety check (diet + allergy conflicts only) when the server
 * cannot be reached. Full nutrition scoring & curated swaps live on the server.
 */
export function basicOfflineProductVerdict(facts: ProductFacts, profile: VerdictProfile): ProductVerdict {
  const { concerns, minus, notes } = evaluateIngredientConflicts(facts, profile);
  const reasons: VerdictReason[] = [
    ...minus,
    ...notes,
    { kind: "note", text: "Offline check only — reconnect for the full nutrition verdict." },
  ];
  const blocking = concerns.includes("diet") || concerns.includes("allergy");
  return {
    level: blocking ? "avoid" : "okay",
    healthScore: blocking ? 25 : 50,
    reasons,
    concerns,
  };
}

/** The verdict in a few words. */
export function verdictHeadline(level: VerdictLevel): string {
  switch (level) {
    case "good":
      return "Good pick for you";
    case "okay":
      return "Fine now and then";
    case "limit":
      return "Better to limit";
    case "avoid":
      return "Not for you";
  }
}
