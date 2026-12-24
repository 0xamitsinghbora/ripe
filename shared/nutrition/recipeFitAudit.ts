/**
 * Deterministic recipe fit auditor for shared/imported recipes.
 * Tells the user honestly whether a recipe fits their diet, allergies, and
 * macro/calorie goals — and offers one-tap customization presets.
 */

import type { Goal, MacroNutrients } from "../domain";
import type { DietaryPreference } from "../plans";

export type RecipeFitVerdict = "good_fit" | "customize" | "not_recommended";

export type RecipeFitFlag = {
  id: string;
  severity: "info" | "caution" | "high";
  title: string;
  detail: string;
};

export type RecipeCustomizePreset =
  | "higher_protein"
  | "lighter"
  | "veg_swap"
  | "jain_friendly";

export type RecipeFitAudit = {
  verdict: RecipeFitVerdict;
  summary: string;
  flags: RecipeFitFlag[];
  suggestions: { preset: RecipeCustomizePreset; label: string; promptAddon: string }[];
};

const MEAT_FISH_RE = /\b(chicken|mutton|lamb|beef|pork|fish|salmon|tuna|prawn|shrimp|bacon|turkey|keema)\b/i;
const EGG_RE = /\b(egg|eggs|egg white|anda|omelette)\b/i;
const DAIRY_RE = /\b(paneer|milk|curd|dahi|yogurt|cheese|butter|ghee|cream|whey)\b/i;
const JAIN_AVOID_RE = /\b(onion|garlic|potato|aloo|carrot|gajar|radish|mooli|beetroot|ginger|adrak)\b/i;

export function auditRecipeFit(input: {
  name: string;
  ingredientNames: readonly string[];
  calories: number;
  macros: MacroNutrients;
  goal?: Goal;
  dietaryPreference?: DietaryPreference;
  allergies?: readonly string[];
  dailyCalories?: number;
  dailyProtein?: number;
}): RecipeFitAudit {
  const hay = `${input.name} ${input.ingredientNames.join(" ")}`.toLowerCase();
  const flags: RecipeFitFlag[] = [];
  const suggestions: { preset: RecipeCustomizePreset; label: string; promptAddon: string }[] = [];
  const pushSuggestion = (preset: RecipeCustomizePreset, label: string, promptAddon: string) => {
    if (!suggestions.some((s) => s.preset === preset)) {
      suggestions.push({ preset, label, promptAddon });
    }
  };

  // Allergens
  const allergies = (input.allergies ?? []).map((a) => a.trim().toLowerCase()).filter((a) => a && a !== "none");
  for (const allergen of allergies) {
    if (hay.includes(allergen)) {
      flags.push({
        id: `allergen-${allergen}`,
        severity: "high",
        title: `Contains ${allergen}`,
        detail: `${allergen} is in your avoid/allergy list. Customize it before saving.`,
      });
    }
  }

  // Dietary preference conflicts
  const diet = input.dietaryPreference ?? "none";
  if (diet !== "none") {
    const hasMeat = MEAT_FISH_RE.test(hay);
    const hasEgg = EGG_RE.test(hay);
    const hasDairy = DAIRY_RE.test(hay);
    const hasJainAvoid = JAIN_AVOID_RE.test(hay);

    if (diet === "vegetarian" && (hasMeat || hasEgg)) {
      flags.push({
        id: "diet-veg",
        severity: "high",
        title: "Not vegetarian",
        detail: "Includes meat, fish, or eggs — swap them for paneer, tofu, soya, or dal.",
      });
      pushSuggestion("veg_swap", "Make vegetarian", "Replace meat/fish/eggs with paneer, tofu, or dal.");
    } else if (diet === "vegan" && (hasMeat || hasEgg || hasDairy)) {
      flags.push({
        id: "diet-vegan",
        severity: "high",
        title: "Not vegan",
        detail: "Contains animal ingredients — swap for tofu, legumes, or plant alternatives.",
      });
      pushSuggestion("veg_swap", "Make vegan", "Make 100% vegan using tofu, dal, or plant milk.");
    } else if (diet === "eggetarian" && hasMeat) {
      flags.push({
        id: "diet-egg",
        severity: "high",
        title: "Contains meat or fish",
        detail: "Swap meat/fish for eggs, paneer, or soya chunks to match your diet.",
      });
      pushSuggestion("veg_swap", "Swap for eggs/veg", "Replace meat/fish with eggs or paneer.");
    } else if (diet === "jain" && (hasMeat || hasEgg || hasJainAvoid)) {
      flags.push({
        id: "diet-jain",
        severity: "high",
        title: "Not Jain-friendly",
        detail: "Contains meat, eggs, onion, garlic, or root vegetables.",
      });
      pushSuggestion("jain_friendly", "Make Jain-friendly", "Remove onion, garlic, ginger, root vegetables, meat, and eggs.");
    }
  }

  // Calorie fit for single meal
  const dailyCal = input.dailyCalories && input.dailyCalories > 0 ? input.dailyCalories : 2000;
  const kcalShare = input.calories / dailyCal;
  if (input.goal === "lose" && kcalShare > 0.36) {
    flags.push({
      id: "cal-high",
      severity: "caution",
      title: `Heavy for weight loss (${Math.round(input.calories)} kcal)`,
      detail: `That's ~${Math.round(kcalShare * 100)}% of your daily target in one meal. A lighter version fits easier.`,
    });
    pushSuggestion("lighter", "Make lighter", `Lighter version around ${Math.round(dailyCal * 0.27)} kcal with less oil/cream.`);
  } else if (input.calories > dailyCal * 0.5) {
    flags.push({
      id: "cal-very-high",
      severity: "caution",
      title: `Very calorie-dense (${Math.round(input.calories)} kcal)`,
      detail: "Takes over half your daily calorie budget in one serving.",
    });
    pushSuggestion("lighter", "Make lighter", `Scale portions and cut excess oil to around ${Math.round(dailyCal * 0.3)} kcal.`);
  }

  // Protein fit
  const proteinRatio = input.calories > 0 ? (input.macros.protein * 4) / input.calories : 0;
  if (input.calories >= 250 && input.macros.protein < 18 && proteinRatio < 0.16) {
    flags.push({
      id: "protein-low",
      severity: "caution",
      title: `Low protein (${Math.round(input.macros.protein)} g)`,
      detail: "Adding a solid protein base helps keep you full and supports muscle.",
    });
    pushSuggestion("higher_protein", "Boost protein", "Increase protein to at least 28-35g using paneer, Greek yogurt/hung curd, soya, tofu, eggs, or chicken.");
  }

  // Fat ratio check
  const fatRatio = input.calories > 0 ? (input.macros.fat * 9) / input.calories : 0;
  if (input.calories >= 250 && fatRatio > 0.45) {
    flags.push({
      id: "fat-high",
      severity: "info",
      title: "High in fat / oil",
      detail: `~${Math.round(fatRatio * 100)}% of calories come from fat. Trim ghee/oil/cream to free up calories.`,
    });
    pushSuggestion("lighter", "Less oil & fat", "Cut cooking oil/cream in half and swap heavy cream for hung curd.");
  }

  // Always offer helpful tweaks if none yet
  if (suggestions.length === 0) {
    pushSuggestion("higher_protein", "Boost protein", "Increase protein modestly while keeping calories similar.");
    pushSuggestion("lighter", "Lighter version", "Reduce calories by ~20% with less oil.");
  }

  const hasHigh = flags.some((f) => f.severity === "high");
  const hasCaution = flags.some((f) => f.severity === "caution");
  const verdict: RecipeFitVerdict = hasHigh ? "not_recommended" : hasCaution ? "customize" : "good_fit";
  const summary =
    verdict === "not_recommended"
      ? "Doesn't match your diet or allergy settings as written — customize before saving."
      : verdict === "customize"
        ? "Tasty idea, with a couple tweaks that would make it fit your targets better."
        : "Fits your diet and targets cleanly — ready to save and suggest in your plan.";

  return { verdict, summary, flags, suggestions };
}
