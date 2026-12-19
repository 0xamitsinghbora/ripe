import { formatAmountParts } from "@/lib/food/formatAmount";
import { amountParts } from "@/shared/food/foodUnits";
import type { MealRecipe } from "@/shared/api";
import type { DietPlanMeal } from "@/shared/plans";

const SPOON_OIL_RE = /\b(?:oil|ghee|butter)\b/i;
const KATORI_FOOD_RE =
  /\b(?:dal|daal|rajma|chole|chana|kadhi|sambar|rasam|curry|sabzi|sabji|bhurji|khichdi|poha|upma|daliya|oats|porridge|curd|dahi|raita|sprouts|salad|cooked\s+rice|steamed.*rice|jeera\s+rice|brown\s+rice)\b/i;
const GLASS_DRINK_RE = /\b(?:milk|lassi|buttermilk|chaas|shake|smoothie)\b/i;
const NO_COOK_RE = /\b(?:fruit|banana|apple|orange|curd|dahi|milk|almonds?|walnuts?|peanuts?|dates?|whey)\b/i;

function roundQuarter(n: number): number {
  return Math.round(n * 4) / 4;
}

function formatFraction(n: number): string {
  const whole = Math.floor(n + 1e-6);
  const rem = Math.round((n - whole) * 4);
  const frac = rem === 1 ? "¼" : rem === 2 ? "½" : rem === 3 ? "¾" : "";
  if (rem === 4) return String(whole + 1);
  if (whole === 0 && frac) return frac;
  if (frac) return `${whole} ${frac}`;
  return String(whole || n);
}

/**
 * Formats a food portion into intuitive kitchen household units (`tsp`, `tbsp`,
 * `katori`, `glass`, or countable `pieces`) alongside or instead of pure grams
 * so a cook, parent, or PG kitchen can measure without a weighing scale.
 */
export function formatCookHouseholdUnit(name: string, grams: number): string {
  const base = formatAmountParts(amountParts(name, grams));
  if (!Number.isFinite(grams) || grams <= 0) return base;

  // More than 4 tbsp is a dish named after the fat ("Butter chicken"), not a spoonful of it.
  if (SPOON_OIL_RE.test(name) && grams <= 60) {
    if (grams < 12) {
      const tsp = roundQuarter(grams / 5);
      return tsp > 0 ? `${formatFraction(tsp)} tsp` : base;
    }
    const tbsp = roundQuarter(grams / 15);
    return tbsp > 0 ? `${formatFraction(tbsp)} tbsp` : base;
  }

  if (GLASS_DRINK_RE.test(name)) {
    const glasses = roundQuarter(grams / 250);
    if (glasses >= 0.5 && glasses <= 2.5) {
      return `${formatFraction(glasses)} glass (${base})`;
    }
  }

  if (KATORI_FOOD_RE.test(name)) {
    const katori = roundQuarter(grams / 150);
    if (katori >= 0.25 && katori <= 4) {
      return `${formatFraction(katori)} katori (${base})`;
    }
  }

  return base;
}

type CookModeFoodInput = {
  name: string;
  grams: number;
  leftover?: DietPlanMeal["foods"][number]["leftover"];
};

type CookModeCardInput = {
  meal: { name: string; foods: CookModeFoodInput[]; cook?: DietPlanMeal["cook"] };
  slotLabel: string;
  recipe?: MealRecipe;
  formatFood?: (name: string) => string;
};

/**
 * Formats one planned meal as a concise, WhatsApp-ready English
 * instruction card in household units for a cook, parent, or PG kitchen.
 * Works cleanly offline using plan portions, and enriches with prep/cook steps when loaded.
 */
export function formatCookModeCard({
  meal,
  slotLabel,
  recipe,
  formatFood = (n) => n,
}: CookModeCardInput): string {
  const lines: string[] = [
    `*${slotLabel} · ${meal.name}*`,
  ];

  if (recipe && recipe.prepMinutes + recipe.cookMinutes > 0) {
    lines.push(`Prep ${recipe.prepMinutes} min · Cook ${recipe.cookMinutes} min`);
  }

  const rawItems = recipe?.ingredients.length
    ? recipe.ingredients.map((item) => `• ${item.name}${item.amount ? ` — ${item.amount}` : ""}`)
    : meal.foods.map(
        (food) =>
          `• ${formatFood(food.name)} — ${formatCookHouseholdUnit(food.name, food.grams)}${
            food.leftover ? " (leftover)" : ""
          }`,
      );

  if (rawItems.length > 0) {
    lines.push("", "*Portions & ingredients*", ...rawItems);
  }

  if (recipe?.steps.length) {
    lines.push(
      "",
      "*Steps*",
      ...recipe.steps.slice(0, 6).map((step, i) => `${i + 1}. ${step}`),
    );
  } else {
    const cookedOnly = meal.foods.filter((f) => !NO_COOK_RE.test(f.name) && !f.leftover);
    if (cookedOnly.length > 0) {
      lines.push("", "Keep cooking oil or ghee to 1–2 tsp max for tempering.");
    }
  }

  if (recipe?.tips.length) {
    lines.push("", ...recipe.tips.slice(0, 2).map((tip) => `💡 ${tip}`));
  }

  return lines.join("\n");
}
