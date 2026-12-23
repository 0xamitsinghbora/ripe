/**
 * Transforms solved draft meals into DietPlan API output, costs, nutrition summaries, and notes.
 */
import type { PlanLocale } from "../../../../shared/api";
import type { DietPlanMeal, DietPlanMealFood, Flavor, Micronutrient, PlanNutrition, Texture } from "../../../../shared/plans";
import { addPlanNutrientsInPlace, aminoAcidScore, emptyNutrients, FIBER_PER_1000_KCAL, roundNutrients, PREBIOTIC_MIN_G, saltAllowance, type NutrientTargets, type PlanNutrientKey } from "../../../../shared/plans/nutrients";
import { adaptationStateForWeek, rampedFiberBand, rampedPrebioticMinG, type AdaptationWeek } from "../../../../shared/plans/adaptation";
import type { BudgetTier, FoodTemplate } from "../../../../shared/plans/regionalDatabases";
import type { EngineDeps } from "../../../../shared/planning/deps";
import { rotateFlavorFirstVariant, type MealArchetype, type ResolvedCulinary } from "./mealArchetypes";
import { formatMoneyWhole, round1 } from "../../../../shared/math";
import { AISLE } from "./mealEngineFoodFacts";
import { kcalOf, sumFoods } from "./mealEngineNutrients";
import { cookOf, effectiveCostPer100g, foodNutrients, isBought } from "./mealEngineRequest";
import { antiCravingSlotIndex, itemsMinutes } from "./mealEngineScoring";
import type { DraftMeal, Item, NormalizedMealRequest } from "./mealEngineTypes";

// --- Output ------------------------------------------------------------------------------

/** What a day's food costs, in the food list's currency. */
export function dayCost(meals: readonly { items: readonly Item[] }[], req: NormalizedMealRequest): number {
  return meals.reduce(
    (sum, m) => sum + m.items.reduce((s, it) => s + (it.grams / 100) * effectiveCostPer100g(it.food, req), 0),
    0
  );
}

export function mealName(meal: { archetype: MealArchetype; items: Item[] }): string {
  const labels = new Map<string, string>(meal.items.map((it) => [it.role, it.food.label]));
  // "Labneh with Dates & Pomegranate and Pita", not "... Dates & Pomegranate & Pita".
  const template = [...labels.values()].some((l) => l.includes("&"))
    ? meal.archetype.nameTemplate.replace(/ & /g, " and ")
    : meal.archetype.nameTemplate;
  const rendered = template.replace(/\{(\w+)\}/g, (token, role: string) => labels.get(role) ?? "");
  return rendered
    .replace(/\s*(?:&|and)\s*(?=(?:$|,|&|\band\b|\bThali\b))/gi, "")
    .replace(/,\s*(?=(?:$|&|\band\b|\bThali\b))/gi, "")
    .replace(/\bwith\s+(?:&|and)\s*/gi, "with ")
    .replace(/\bwith\s*$/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function planFood(food: FoodTemplate, grams: number): DietPlanMealFood {
  const f = grams / 100;
  const m = food.macrosPer100g;
  const macros = { protein: round1(m.protein * f), fat: round1(m.fat * f), carbs: round1(m.carbs * f) };
  return {
    name: food.name,
    grams,
    macros,
    calories: Math.round(kcalOf(macros)),
    aisle: AISLE[food.category],
    fiber: round1(food.profile.fiber * f),
  };
}

export const MICRONUTRIENTS: Micronutrient[] = [
  "iron",
  "calcium",
  "potassium",
  "magnesium",
  "zinc",
  "iodine",
  "folate",
  "b12",
  "vitA",
  "vitC",
  "vitD",
  "vitE",
  "vitK",
  "omega3",
];

/** `Micronutrient` tags and the tracked amounts they stand for (omega-3 counts ALA, EPA and DHA). */
export const RICH_IN_KEYS: Partial<Record<Micronutrient, PlanNutrientKey[]>> = {
  iron: ["iron"],
  calcium: ["calcium"],
  potassium: ["potassium"],
  magnesium: ["magnesium"],
  zinc: ["zinc"],
  folate: ["folate"],
  b12: ["b12"],
  vitA: ["vitA"],
  vitC: ["vitC"],
  vitD: ["vitD"],
  vitE: ["vitE"],
  vitK: ["vitK"],
};
/** Grams of omega-3 (ALA + EPA + DHA) a day's foods need to count as rich in it. */
export const OMEGA3_RICH_GRAMS = 1.6;

/**
 * A sized day's nutrition beyond macros: fibre, gut health, every tracked
 * nutrient with its target, and how complete the day's protein is.
 */
export function dayNutrition(
  meals: readonly { items: readonly Item[] }[],
  targets: NutrientTargets,
  targetKcal: number,
  fiberPer1000Kcal = FIBER_PER_1000_KCAL,
  adaptationWeek: AdaptationWeek = 4
): PlanNutrition {
  const items = meals.flatMap((m) => m.items);
  const foods = items.map((it) => planFood(it.food, it.grams));
  const kcal = foods.reduce((sum, f) => sum + (f.calories ?? 0), 0);
  const grams = foods.reduce((sum, f) => sum + f.grams, 0);
  const protein = foods.reduce((sum, f) => sum + f.macros.protein, 0);
  const named = (gut: "probiotic" | "prebiotic") => [
    ...new Set(items.filter((it) => it.food.profile.gut.includes(gut)).map((it) => it.food.label)),
  ];
  const nutrients = emptyNutrients();
  for (const it of items) addPlanNutrientsInPlace(nutrients, foodNutrients(it.food), it.grams);
  const state = adaptationStateForWeek(adaptationWeek);
  const band = rampedFiberBand(targetKcal, fiberPer1000Kcal, state);
  const prebioticTarget = rampedPrebioticMinG(PREBIOTIC_MIN_G, state);
  const score = aminoAcidScore(nutrients, protein);
  return {
    fiber: round1(foods.reduce((sum, f) => sum + (f.fiber ?? 0), 0)),
    fiberTarget: Math.round(band.min),
    fiberMax: Math.round(band.max),
    ...(state.isRamping ? { prebioticTarget } : {}),
    probiotics: named("probiotic"),
    prebiotics: named("prebiotic"),
    // A day is rich in a nutrient when its foods reach the daily target.
    richIn: MICRONUTRIENTS.filter((m) =>
      m === "omega3"
        ? nutrients.ala + nutrients.epa + nutrients.dha >= OMEGA3_RICH_GRAMS
        : (RICH_IN_KEYS[m] ?? []).some((k) => targets[k]?.min !== undefined && nutrients[k] >= targets[k].min)
    ),
    energyDensity: grams > 0 ? Math.round((kcal / grams) * 100) / 100 : 0,
    saltGrams: saltAllowance(nutrients.sodium),
    nutrients: roundNutrients(nutrients),
    nutrientTargets: targets,
    ...(score ? { aminoAcidScore: score } : {}),
  };
}

/** A meal's flavors or textures, most common first (ties in first-seen order). */
export function mostCommon<T extends string>(lists: readonly (readonly T[])[]): T[] {
  const counts = new Map<T, number>();
  for (const list of lists) for (const x of list) counts.set(x, (counts.get(x) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([x]) => x);
}

export function toPlanMeal(
  draft: DraftMeal,
  locale: PlanLocale,
  deps: EngineDeps,
  req: NormalizedMealRequest,
  weekday?: number,
): { meal: DietPlanMeal; cost: number } {
  const foods = draft.items.map((it) => ({
    ...planFood(it.food, it.grams),
    ...(it.leftover ? { leftover: true as const } : {}),
    ...(it.role === "carry" ? { carry: true as const } : {}),
  }));
  const cost = draft.items.reduce((sum, it) => sum + (it.grams / 100) * effectiveCostPer100g(it.food, req), 0);
  const totals = sumFoods(foods);
  const cook = cookOf(req, draft.mealType);
  // Only what the user makes: the carried protein is packed from home, the rest comes from the mess.
  const made = isBought(cook) ? draft.items.filter((it) => it.role === "carry") : cook === "self" ? draft.items : [];
  const minutes = itemsMinutes(made, req);
  const flavorFinish =
    draft.mealType !== "snack" && cook === "self"
      ? rotateFlavorFirstVariant(
          draft.archetype.id,
          req.cuisine,
          (weekday ?? 0) * 7 + draft.slotIndex + req.variant,
          { allergies: req.allergies, avoid: req.avoid, diet: req.diet, fasting: req.fasting },
        ).finishNote
      : undefined;
  return {
    meal: {
      id: deps.newId(),
      name: mealName(draft),
      mealType: draft.mealType,
      ...(req.mealsPerDay === 2
        ? { slot: draft.slotIndex === 0 ? ("sehri" as const) : ("iftar" as const) }
        : req.ramzanMode && req.mealsPerDay === 3
          ? {
              slot:
                draft.slotIndex === 0
                  ? ("sehri" as const)
                  : draft.slotIndex === 1
                    ? ("iftar" as const)
                    : ("post_taraweeh" as const),
            }
          : {}),
      foods,
      totalCalories: totals.calories,
      totalMacros: { protein: totals.protein, fat: totals.fat, carbs: totals.carbs },
      estimatedCost: formatCurrency(cost, locale),
      fiber: round1(foods.reduce((sum, f) => sum + (f.fiber ?? 0), 0)),
      flavors: mostCommon<Flavor>(draft.items.map((it) => it.food.profile.flavors)),
      textures: mostCommon<Texture>(draft.items.map((it) => it.food.profile.textures)),
      ...(cook !== "self" ? { cook } : {}),
      ...(minutes.total > 0 ? { minutes } : {}),
      ...(draft.slotIndex === antiCravingSlotIndex(req) ? { antiCraving: true } : {}),
      ...(flavorFinish ? { flavorFinish } : {}),
    },
    cost,
  };
}

export function formatCurrency(amount: number, locale: PlanLocale): string {
  return formatMoneyWhole(locale.currencySymbol, amount);
}

export const BUDGET_NAMES: Record<string, true> = { budget: true, moderate: true, premium: true };
export const BUDGET_LABEL: Record<BudgetTier, string> = {
  budget: "Budget-Friendly",
  moderate: "Balanced / Moderate",
  premium: "Flexible / Premium",
};

/** English labels for the generated notes. The app shows localized labels elsewhere. */
export const CULINARY_LABEL: Record<ResolvedCulinary, string> = {
  indian: "Indian",
};

export function planNotes(req: NormalizedMealRequest, dailyCost: string): string {
  const t = req.targets;
  const badge =
    req.goal === "lose" ? "Fat Loss & Cutting" : req.goal === "gain" ? "Muscle Hypertrophy & Bulking" : "Metabolic Maintenance";
  const summary =
    req.goal === "lose"
      ? `Caloric deficit with high protein (${t.protein}g) to maximize fat reduction while preserving lean muscle mass.`
      : req.goal === "gain"
        ? `Anabolic surplus with high complex carbs (${t.carbs}g) and optimal protein (${t.protein}g) to fuel hypertrophy.`
        : `Balanced energy and macronutrients (${t.protein}g P / ${t.carbs}g C / ${t.fat}g F) for body recomposition.`;
  const diet =
    req.diet === "vegetarian"
      ? "Vegetarian"
      : req.diet === "none"
        ? "Non-veg"
        : req.diet.charAt(0).toUpperCase() + req.diet.slice(1);
  const b12Note = req.diet === "vegan" ? " Include B12-fortified foods or a vitamin B12 supplement." : "";
  const rampNote =
    req.adaptationWeek !== undefined && req.adaptationWeek < 4
      ? ` Week ${req.adaptationWeek} gentle ramp: protein, fibre and prebiotics step up gradually over 3 weeks alongside hydration.`
      : "";
  return `${badge}: ${summary} Tailored for ${diet} lifestyle with authentic ${CULINARY_LABEL[req.cuisine]} staples (~${dailyCost} / day).${b12Note}${rampNote}`;
}
