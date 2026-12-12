import type { TranslateFn } from "@/lib/i18n/engine";
import { amountParts, type AmountParts } from "@/shared/food/foodUnits";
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

function formatBaseAmount(parts: AmountParts, t: TranslateFn): string {
  if (parts.unit === "piece") return t("foodUnits.piece", { count: parts.value });
  if (parts.unit === "slice") return t("foodUnits.slice", { count: parts.value });
  return `${parts.value} ${parts.unit}`;
}

/**
 * Formats a food portion into intuitive kitchen household units (`tsp`, `tbsp`,
 * `katori`, `glass`, or countable `pieces`) alongside or instead of pure grams
 * so a cook, parent, or PG kitchen can measure without a weighing scale (ISS-085).
 */
export function formatCookHouseholdUnit(name: string, grams: number, t: TranslateFn): string {
  const base = formatBaseAmount(amountParts(name, grams), t);
  if (!Number.isFinite(grams) || grams <= 0) return base;

  if (SPOON_OIL_RE.test(name)) {
    if (grams < 12) {
      const tsp = roundQuarter(grams / 5);
      return tsp > 0 ? t("cookMode.unit.tsp", { amount: formatFraction(tsp) }) : base;
    }
    const tbsp = roundQuarter(grams / 15);
    return tbsp > 0 ? t("cookMode.unit.tbsp", { amount: formatFraction(tbsp) }) : base;
  }

  if (GLASS_DRINK_RE.test(name)) {
    const glasses = roundQuarter(grams / 250);
    if (glasses >= 0.5 && glasses <= 2.5) {
      return `${t("cookMode.unit.glass", { amount: formatFraction(glasses) })} (${base})`;
    }
  }

  if (KATORI_FOOD_RE.test(name)) {
    const katori = roundQuarter(grams / 150);
    if (katori >= 0.25 && katori <= 4) {
      return `${t("cookMode.unit.katori", { amount: formatFraction(katori) })} (${base})`;
    }
  }

  return base;
}

export type CookModeFoodInput = {
  name: string;
  grams: number;
  leftover?: DietPlanMeal["foods"][number]["leftover"];
};

export type CookModeCardInput = {
  meal: { name: string; foods: CookModeFoodInput[]; cook?: DietPlanMeal["cook"] };
  slotLabel: string;
  language?: string;
  recipe?: MealRecipe;
  t: TranslateFn;
  translateFood?: (name: string) => string;
};

/**
 * Formats one planned meal as a concise, WhatsApp-ready regional/Hindi or English
 * instruction card in household units for a cook, parent, or PG kitchen (ISS-085).
 * Works cleanly offline using plan portions, and enriches with prep/cook steps when loaded.
 */
export function formatCookModeCard({
  meal,
  slotLabel,
  recipe,
  t,
  translateFood = (n) => n,
}: CookModeCardInput): string {
  const lines: string[] = [
    `*${t("cookMode.header", { slot: slotLabel, meal: meal.name })}*`,
  ];

  if (recipe && recipe.prepMinutes + recipe.cookMinutes > 0) {
    lines.push(t("recipe.times", { prep: recipe.prepMinutes, cook: recipe.cookMinutes }));
  }

  const rawItems = recipe?.ingredients.length
    ? recipe.ingredients.map((item) => `• ${item.name}${item.amount ? ` — ${item.amount}` : ""}`)
    : meal.foods.map(
        (food) =>
          `• ${translateFood(food.name)} — ${formatCookHouseholdUnit(food.name, food.grams, t)}${
            food.leftover ? ` (${t("dietPlan.leftover")})` : ""
          }`,
      );

  if (rawItems.length > 0) {
    lines.push("", `*${t("cookMode.itemsHeading")}*`, ...rawItems);
  }

  if (recipe?.steps.length) {
    lines.push(
      "",
      `*${t("recipe.steps")}*`,
      ...recipe.steps.slice(0, 6).map((step, i) => `${i + 1}. ${step}`),
    );
  } else {
    const cookedOnly = meal.foods.filter((f) => !NO_COOK_RE.test(f.name) && !f.leftover);
    if (cookedOnly.length > 0) {
      lines.push("", t("cookMode.oilNote"));
    }
  }

  if (recipe?.tips.length) {
    lines.push("", ...recipe.tips.slice(0, 2).map((tip) => `💡 ${tip}`));
  }

  return lines.join("\n");
}
