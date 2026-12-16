import type { BarcodeProduct } from "../barcode";
import type { FdcRawNutrients, Goal, LifestyleCondition } from "../domain";
import { round1 } from "../math";
import type { NutritionLabel } from "../nutritionLabel";
import computeHealthScore from "./computeHealthScore";
import {
  allergyLabel,
  ingredientConflicts,
  needsIngredientCheck,
  type DietaryPreference,
} from "./ingredientConflicts";

/**
 * Says whether a packaged food suits this person, and why. Rules, not a model:
 * the UK front-of-pack thresholds (half for drinks) for sugar, saturated fat and
 * salt, the health score for the whole picture, then the person's goal,
 * conditions, diet and allergies on top.
 */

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

/** [medium, high] per 100 g of food; drinks use half. */
const SUGAR_G = [5, 22.5] as const;
/** A drink this sweet is a soft drink or juice drink, whatever the band says. */
const SUGARY_DRINK_G = 5;
const SATURATED_FAT_G = [1.5, 5] as const;
/** Salt 0.3 g and 1.5 g, as sodium. */
const SODIUM_MG = [120, 600] as const;
/** Measurable trans fat: labels print 0.1 g for "none" after rounding. */
const TRANS_FAT_G = 0.2;
/** Energy-dense: easy to eat a lot of calories without noticing. */
const CALORIE_DENSE_KCAL = 400;
const HIGH_PROTEIN_G = 10;
const FIBER_G = [3, 6] as const;
/** Mostly carbohydrate with little fibre: a fast blood-sugar rise. */
const REFINED_CARBS_G = 55;

const GOOD_SCORE = 55;
const POOR_SCORE = 30;

const SUGAR_SENSITIVE: readonly LifestyleCondition[] = ["prediabetes", "pcos"];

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

/** The health score from facts, with sodium back in grams as the score expects. */
function healthScoreOf(facts: ProductFacts): number {
  const p = facts.per100g;
  const nutrients: FdcRawNutrients = {
    protein: p.protein,
    totalLipidFat: p.fat,
    carbohydrateByDifference: p.carbs,
    ...(p.sugar !== undefined ? { sugarsTotal: p.sugar } : {}),
    ...(p.fiber !== undefined ? { fiberTotalDietary: p.fiber } : {}),
    ...(p.saturatedFat !== undefined ? { fattyAcidsTotalSaturated: p.saturatedFat } : {}),
    ...(p.transFat !== undefined ? { fattyAcidsTotalTrans: p.transFat } : {}),
    ...(p.sodiumMg !== undefined ? { sodiumNa: p.sodiumMg / 1000 } : {}),
  };
  return computeHealthScore(nutrients, { protein: p.protein, carbs: p.carbs, fat: p.fat });
}

function band(value: number, [medium, high]: readonly [number, number], liquid: boolean): "low" | "medium" | "high" {
  const scale = liquid ? 0.5 : 1;
  if (value > high * scale) return "high";
  if (value > medium * scale) return "medium";
  return "low";
}

function amount(value: number, unit: "g" | "mg", liquid: boolean): string {
  return `${String(unit === "mg" ? Math.round(value) : round1(value))} ${unit} per 100 ${liquid ? "ml" : "g"}`;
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

/** The verdict for one person. */
export function productVerdict(facts: ProductFacts, profile: VerdictProfile): ProductVerdict {
  const p = facts.per100g;
  const liquid = facts.liquid === true;
  const conditions = profile.conditions ?? [];
  const allergies = profile.allergies ?? [];
  const sugarSensitive = conditions.some((c) => SUGAR_SENSITIVE.includes(c));
  const minus: VerdictReason[] = [];
  const plus: VerdictReason[] = [];
  const notes: VerdictReason[] = [];
  const concerns = new Set<VerdictConcern>();
  /** Points against it from nutrition alone, not diet or allergy. */
  let nutritionFlags = 0;
  const against = (concern: VerdictConcern, text: string) => {
    concerns.add(concern);
    minus.push({ kind: "minus", text });
    if (concern !== "diet" && concern !== "allergy") nutritionFlags += 1;
  };

  // What's in it: diet and allergies come first, they decide on their own.
  if (needsIngredientCheck(profile.diet, allergies)) {
    if (facts.ingredientsText?.trim()) {
      const found = ingredientConflicts(facts.ingredientsText, profile.diet, allergies);
      if (found.diet.length > 0 && profile.diet) {
        against("diet", `Not ${DIET_NAMES[profile.diet]}: contains ${listWords(found.diet)}.`);
      }
      for (const hit of found.allergies) {
        against("allergy", `Contains ${listWords(hit.found)}, and you avoid ${allergyLabel(hit.allergy)}.`);
      }
      for (const trace of found.traces) {
        notes.push({ kind: "note", text: `May contain traces of ${allergyLabel(trace)}.` });
      }
    } else {
      notes.push({ kind: "note", text: "No ingredient list here, so check the pack for anything you avoid." });
    }
  }

  const sugar = Math.max(p.sugar ?? 0, p.addedSugar ?? 0);
  const sugarBand = band(sugar, SUGAR_G, liquid);
  if (sugarBand === "high") {
    against("sugar", `High in sugar: ${amount(sugar, "g", liquid)}${sugarSensitive ? ", hard on blood sugar" : ""}.`);
  } else if (sugarBand === "medium" && liquid && sugar >= SUGARY_DRINK_G) {
    against("sugar", `Sugary drink: ${amount(sugar, "g", liquid)}, about ${String(Math.round((sugar * 2.5) / 4))} teaspoons in a 250 ml glass.`);
  } else if (sugarBand === "medium" && sugarSensitive) {
    against("sugar", `${amount(sugar, "g", liquid)} of sugar, worth keeping low with your blood sugar.`);
  }

  if (p.transFat !== undefined && p.transFat >= TRANS_FAT_G) {
    against("transFat", `Has trans fat (${amount(p.transFat, "g", liquid)}), which no amount is safe for.`);
  } else if (facts.ingredientsText && /hydrogenated|vanaspati/i.test(facts.ingredientsText)) {
    against("transFat", "Made with hydrogenated fat (vanaspati), a source of trans fat.");
  }

  if (p.saturatedFat !== undefined && band(p.saturatedFat, SATURATED_FAT_G, liquid) === "high") {
    against("saturatedFat", `High in saturated fat: ${amount(p.saturatedFat, "g", liquid)}.`);
  }

  if (p.sodiumMg !== undefined && band(p.sodiumMg, SODIUM_MG, liquid) === "high") {
    against("salt", `High in salt: ${amount(p.sodiumMg, "mg", liquid)} of sodium.`);
  }

  if (p.kcal > CALORIE_DENSE_KCAL && profile.goal === "lose") {
    against("calories", `${String(p.kcal)} kcal per 100 g: easy to eat a lot while you're losing weight.`);
  } else if (p.kcal > CALORIE_DENSE_KCAL && profile.goal === "gain") {
    plus.push({ kind: "plus", text: `${String(p.kcal)} kcal per 100 g helps you eat enough to gain.` });
  }

  if (sugarSensitive && p.carbs >= REFINED_CARBS_G && (p.fiber ?? 0) < FIBER_G[0]) {
    against("refinedCarbs", `Mostly fast carbs (${amount(p.carbs, "g", liquid)}) with little fibre.`);
  }

  if (p.protein >= HIGH_PROTEIN_G) {
    plus.push({ kind: "plus", text: `Good protein: ${amount(p.protein, "g", liquid)}.` });
  }
  if (p.fiber !== undefined && p.fiber >= FIBER_G[1]) {
    plus.push({ kind: "plus", text: `High in fibre: ${amount(p.fiber, "g", liquid)}.` });
  } else if (p.fiber !== undefined && p.fiber >= FIBER_G[0]) {
    plus.push({ kind: "plus", text: `Some fibre: ${amount(p.fiber, "g", liquid)}.` });
  }
  if (sugarBand === "low" && p.sugar !== undefined && (p.carbs > 10 || liquid)) {
    plus.push({ kind: "plus", text: "Low in sugar." });
  }

  const healthScore = healthScoreOf(facts);
  const blocking = concerns.has("diet") || concerns.has("allergy");
  let level: VerdictLevel;
  if (blocking) level = "avoid";
  else if (nutritionFlags >= 2 || concerns.has("transFat") || healthScore < POOR_SCORE) level = "limit";
  else if (nutritionFlags === 0 && healthScore >= GOOD_SCORE) level = "good";
  else level = "okay";

  return { level, healthScore, reasons: [...minus, ...plus, ...notes], concerns: [...concerns] };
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
