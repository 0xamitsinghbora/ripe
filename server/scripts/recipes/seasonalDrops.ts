/**
 * Bi-weekly seasonal recipe drop generator & validator (ISS-084, ISS-096).
 * Generates 20-30 seasonal, regionally priced dishes via Gemini (when `--live` /
 * `ai` is passed), validates every ingredient against verified `foodId`s and INR
 * budget bounds, and falls back deterministically to `INDIAN_FOOD_DATABASE`.
 *
 * Run: `npx tsx scripts/recipes/seasonalDrops.ts [--month=12] [--live]`
 */
import { pathToFileURL } from "node:url";
import { indianSeasonForMonth } from "../../../shared/planning/mealEngine";
import { generateSeasonalDrops, type SeasonalDropRecipe } from "../../../shared/planning/seasonalDrops";
import { findPlanFoodByName, type MealTime } from "../../../shared/plans/regionalDatabases";
import { createGemini } from "../../src/ai/gemini";
import { DEFAULT_MODEL, type Ai } from "../../src/ai/model";
import { seasonalDropPrompt } from "../../src/ai/prompts";
import { SEASONAL_DROPS_SCHEMA } from "../../src/ai/schemas";
import type { ResolvedCatalogFood } from "../../src/services/recipes";

export { generateSeasonalDrops, type SeasonalDropRecipe };

const VALID_MEAL_TIMES = new Set<MealTime>(["breakfast", "lunch", "dinner", "snack"]);

function estimateFoodCostInrPer100g(name: string): number {
  const planFood = findPlanFoodByName(name, { labels: true });
  if (planFood) return planFood.costPer100g;
  const lower = name.toLowerCase();
  if (/\b(whey|isolate)\b/.test(lower)) return 220;
  if (/\b(paneer|cheese|almonds?|cashews?|walnuts?)\b/.test(lower)) return 45;
  if (/\b(chicken|fish|mutton|prawn)\b/.test(lower)) return 30;
  if (/\b(tofu|egg)\b/.test(lower)) return 18;
  if (/\b(ghee|butter|oil)\b/.test(lower)) return 28;
  if (/\b(dal|lentil|chana|rajma|soya)\b/.test(lower)) return 14;
  return 7;
}

export async function generateVerifiedSeasonalDrops(options: {
  month?: number;
  maxCostInr?: number;
  count?: number;
  ai?: Ai;
  resolveFood?: (query: string) => ResolvedCatalogFood | null;
} = {}): Promise<{
  drops: SeasonalDropRecipe[];
  rejected: { name: string; reason: string }[];
  generatedByModel: boolean;
}> {
  const month = options.month ?? new Date().getMonth() + 1;
  const season = indianSeasonForMonth(month);
  const maxCostInr = options.maxCostInr ?? 180;
  const targetCount = Math.max(20, Math.min(30, options.count ?? 24));
  const rejected: { name: string; reason: string }[] = [];
  const verified: SeasonalDropRecipe[] = [];
  let generatedByModel = false;

  if (options.ai) {
    try {
      const raw = (await options.ai.json(
        seasonalDropPrompt({ month, season, count: targetCount, maxCostInr }),
        { timeoutMs: 45_000, schema: SEASONAL_DROPS_SCHEMA },
      )) as { recipes?: unknown[] } | null;
      const list = Array.isArray(raw?.recipes) ? raw.recipes : [];
      if (list.length > 0) generatedByModel = true;

      for (const entry of list) {
        if (!entry || typeof entry !== "object") continue;
        const r = entry as Record<string, unknown>;
        const name = typeof r.name === "string" ? r.name.trim().slice(0, 100) : "";
        const rawIngs = Array.isArray(r.ingredients) ? r.ingredients : [];
        if (!name || rawIngs.length === 0) {
          if (name) rejected.push({ name, reason: "missing_ingredients" });
          continue;
        }

        let missingFood: string | null = null;
        let totalKcal = 0;
        let totalProtein = 0;
        let totalGrams = 0;
        let totalCost = 0;
        let primaryFoodId = "";

        for (const rawIng of rawIngs) {
          const o = (rawIng ?? {}) as Record<string, unknown>;
          const ingName = typeof o.name === "string" ? o.name.trim() : "";
          const grams = typeof o.grams === "number" ? o.grams : Number(o.grams);
          if (!ingName || !Number.isFinite(grams) || grams <= 0 || grams > 1000) {
            missingFood = ingName || "invalid_ingredient";
            break;
          }
          const resolved =
            options.resolveFood?.(ingName) ??
            (() => {
              const pf = findPlanFoodByName(ingName, { labels: true });
              if (!pf) return null;
              const cal = pf.macrosPer100g.protein * 4 + pf.macrosPer100g.carbs * 4 + pf.macrosPer100g.fat * 9;
              return {
                foodId: `in_${pf.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
                name: pf.name,
                macrosPer100g: {
                  calories: cal,
                  protein: pf.macrosPer100g.protein,
                  carbs: pf.macrosPer100g.carbs,
                  fat: pf.macrosPer100g.fat,
                },
              };
            })();
          if (!resolved) {
            missingFood = ingName;
            break;
          }
          if (!primaryFoodId) primaryFoodId = resolved.foodId;
          const factor = grams / 100;
          totalGrams += grams;
          totalKcal += resolved.macrosPer100g.calories * factor;
          totalProtein += resolved.macrosPer100g.protein * factor;
          totalCost += estimateFoodCostInrPer100g(ingName) * factor;
        }

        if (missingFood) {
          rejected.push({ name, reason: `unverified_food_id:${missingFood}` });
          continue;
        }
        const estimatedCostInr = Math.max(5, Math.round(totalCost));
        if (estimatedCostInr > maxCostInr) {
          rejected.push({ name, reason: `over_budget:${estimatedCostInr}>${maxCostInr}` });
          continue;
        }
        const caloriesPerServing = Math.round(totalKcal);
        if (caloriesPerServing <= 0) {
          rejected.push({ name, reason: "zero_calories" });
          continue;
        }

        const mealTimesRaw = Array.isArray(r.mealTimes) ? r.mealTimes : [];
        const mealTimes = mealTimesRaw.filter((m): m is MealTime => VALID_MEAL_TIMES.has(m as MealTime));
        const costTier: SeasonalDropRecipe["costTier"] =
          estimatedCostInr <= 60 ? "budget" : estimatedCostInr <= 120 ? "moderate" : "premium";
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
        verified.push({
          id: `drop_${season}_${slug}`,
          foodId: primaryFoodId,
          name,
          season,
          mealTimes: mealTimes.length > 0 ? mealTimes : ["lunch"],
          costTier,
          estimatedCostInr,
          caloriesPerServing,
          proteinPerServing: Math.round(totalProtein * 10) / 10,
          defaultGrams: Math.round(totalGrams),
        });
      }
    } catch {
      // Fallback to deterministic catalog below.
    }
  }

  const seen = new Set(verified.map((d) => d.name.toLowerCase()));
  const fallback = generateSeasonalDrops({ month, maxCostInr, count: targetCount });
  for (const item of fallback) {
    if (verified.length >= targetCount) break;
    if (seen.has(item.name.toLowerCase())) continue;
    seen.add(item.name.toLowerCase());
    verified.push(item);
  }

  return {
    drops: verified.slice(0, targetCount),
    rejected,
    generatedByModel,
  };
}

function parseMonthArg(argv: readonly string[]): number {
  const flag = argv.find((a) => a.startsWith("--month="));
  if (flag) {
    const n = Number(flag.split("=")[1]);
    if (Number.isInteger(n) && n >= 1 && n <= 12) return n;
  }
  return new Date().getMonth() + 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const month = parseMonthArg(process.argv.slice(2));
  const live = process.argv.includes("--live");
  const apiKey = process.env.GEMINI_API_KEY;
  const ai = live && apiKey ? createGemini({ apiKey, model: process.env.AI_MODEL || DEFAULT_MODEL }) : undefined;
  const result = await generateVerifiedSeasonalDrops({ month, ai });
  console.log(
    JSON.stringify(
      {
        month,
        season: result.drops[0]?.season ?? "winter",
        generatedByModel: result.generatedByModel,
        count: result.drops.length,
        rejectedCount: result.rejected.length,
        drops: result.drops,
      },
      null,
      2,
    ),
  );
}
