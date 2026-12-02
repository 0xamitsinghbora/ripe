/**
 * Plan quality report: runs the meal and workout test matrices
 * (.scratch/deterministic-plans/spec.md §D6) through the rules engines and
 * prints how close the plans come to their targets.
 *
 *   npx tsx scripts/planReport.ts [--out report.json]
 *
 * It calls the public generators with a model that always fails, so it
 * measures whatever rules engine is in place.
 */
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DietPlan } from "../../shared/plans";
import type { Ai } from "../src/ai/model";
import { EXERCISE_LIBRARY, MAJOR_MUSCLES } from "../src/plans/engine/exerciseLibrary";
import { generateMealPlan } from "../src/plans/mealPlan";
import { generateWorkoutPlan } from "../src/plans/workoutPlan";
import { mealMatrix, workoutMatrix } from "../test/planMatrix";

const noModel: Ai = { json: () => Promise.reject(new Error("report: rules only")) };

const kcalOf = (m: { protein: number; carbs: number; fat: number }) => m.protein * 4 + m.carbs * 4 + m.fat * 9;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

async function mealReport() {
  const kcalErrors: number[] = [];
  const carbErrors: number[] = [];
  const fatErrors: number[] = [];
  let proteinHits = 0;
  let plansWithRepeats = 0;
  const distinctFoods: number[] = [];
  const names = new Map<string, Set<string>>();
  const times: number[] = [];
  // Beyond macros: fibre, gut, micronutrients, volume, and how meals eat.
  let fiberHits = 0;
  let fiberExcess = 0;
  const fiberPer1000: number[] = [];
  let probioticDays = 0;
  let prebioticDays = 0;
  const microsCovered: number[] = [];
  const density: Record<string, number[]> = { lose: [], maintain: [], gain: [] };
  let mainMeals = 0;
  let textureContrast = 0;
  let crispMeals = 0;
  let flavorful = 0;
  const cases = mealMatrix();

  for (const request of cases) {
    const start = performance.now();
    const plan: DietPlan = await generateMealPlan(noModel, request);
    times.push(performance.now() - start);
    const target = plan.targetMacros!;
    const targetKcal = kcalOf(target);
    kcalErrors.push(Math.abs(plan.totalCalories - targetKcal) / targetKcal);
    carbErrors.push(Math.abs(plan.totalMacros.carbs - target.carbs) / target.carbs);
    fatErrors.push(Math.abs(plan.totalMacros.fat - target.fat) / target.fat);
    if (plan.totalMacros.protein >= target.protein * 0.95) proteinHits++;

    const foods = plan.meals.flatMap((m) => m.foods.map((f) => f.name));
    distinctFoods.push(new Set(foods).size);
    // Grains and cooking oil are normal at more than one meal.
    const nonStaples = plan.meals.flatMap((m) =>
      m.foods.filter((f) => f.aisle !== "grain" && !(f.aisle === "fat" && f.macros.fat >= f.grams * 0.9)).map((f) => f.name)
    );
    if (new Set(nonStaples).size < nonStaples.length) plansWithRepeats++;
    const n = plan.nutrition!;
    if (n.fiber >= n.fiberTarget * 0.9) fiberHits++;
    if (n.fiber > n.fiberTarget * 2) fiberExcess++;
    fiberPer1000.push((n.fiber * 1000) / plan.totalCalories);
    if (n.probiotics.length > 0) probioticDays++;
    if (n.prebiotics.length > 0) prebioticDays++;
    microsCovered.push(n.richIn.length);
    density[plan.goal!]!.push(n.energyDensity);
    for (const meal of plan.meals) {
      if (meal.mealType === "snack") continue;
      mainMeals++;
      const textures = meal.textures ?? [];
      // Contrast: two textures that eat differently, not just "soft" and "tender".
      const groups = new Set(textures.map((t) => (t === "crispy" || t === "crunchy" ? "crisp" : t === "creamy" || t === "liquid" ? "creamy" : t === "juicy" ? "juicy" : "soft")));
      if (groups.size >= 2) textureContrast++;
      if (textures.includes("crispy") || textures.includes("crunchy")) crispMeals++;
      if ((meal.flavors ?? []).length >= 3) flavorful++;
    }
    for (const meal of plan.meals) {
      const key = `${request.culinaryPreference} ${meal.mealType}`;
      const set = names.get(key) ?? new Set<string>();
      set.add(meal.name);
      names.set(key, set);
    }
  }

  times.sort((a, b) => a - b);
  return {
    cases: cases.length,
    kcalErrorMean: mean(kcalErrors),
    kcalErrorMax: Math.max(...kcalErrors),
    kcalWithin5: kcalErrors.filter((e) => e <= 0.05).length / cases.length,
    proteinHitRate: proteinHits / cases.length,
    carbsWithin12: carbErrors.filter((e) => e <= 0.12).length / cases.length,
    fatWithin12: fatErrors.filter((e) => e <= 0.12).length / cases.length,
    plansWithRepeatedFoods: plansWithRepeats / cases.length,
    distinctFoodsPerPlanMean: mean(distinctFoods),
    distinctMealNames: Object.fromEntries([...names].map(([k, v]) => [k, v.size]).sort()),
    msP99: times[Math.floor(times.length * 0.99)] ?? 0,
    fiberHitRate: fiberHits / cases.length,
    fiberOver2x: fiberExcess / cases.length,
    fiberPer1000Mean: mean(fiberPer1000),
    probioticDays: probioticDays / cases.length,
    prebioticDays: prebioticDays / cases.length,
    microsCoveredMean: mean(microsCovered),
    energyDensityMean: Object.fromEntries(Object.entries(density).map(([g, xs]) => [g, Number(mean(xs).toFixed(2))])),
    mealsWithTextureContrast: textureContrast / mainMeals,
    mealsWithCrunch: crispMeals / mainMeals,
    mealsWith3Flavors: flavorful / mainMeals,
  };
}

async function workoutReport() {
  const byName = new Map(EXERCISE_LIBRARY.map((e) => [e.name, e]));
  const sessionMinutes: number[] = [];
  const sets: Record<string, number[]> = Object.fromEntries(MAJOR_MUSCLES.map((m) => [m, []]));
  let unknownExercises = 0;
  const cases = workoutMatrix();

  for (const { request } of cases) {
    const plan = await generateWorkoutPlan(noModel, request);
    const totals: Record<string, number> = Object.fromEntries(MAJOR_MUSCLES.map((m) => [m, 0]));
    for (const day of plan.days) {
      // Rough time: ~40 s of work per set, plus rest, changeovers and a warm-up.
      let seconds = 5 * 60;
      for (const ex of day.exercises) {
        seconds += ex.sets * (40 + ex.restSeconds) + 60;
        const lib = byName.get(ex.name);
        if (!lib) {
          unknownExercises++;
          continue;
        }
        for (const m of lib.primary) if (m in totals) totals[m]! += ex.sets;
        for (const m of lib.secondary) if (m in totals) totals[m]! += ex.sets * 0.5;
      }
      sessionMinutes.push(seconds / 60);
    }
    for (const m of MAJOR_MUSCLES) sets[m]!.push(totals[m]!);
  }

  return {
    cases: cases.length,
    sessionMinutesMean: mean(sessionMinutes),
    sessionMinutesMax: Math.max(...sessionMinutes),
    weeklySetsMean: Object.fromEntries(MAJOR_MUSCLES.map((m) => [m, Number(mean(sets[m]!).toFixed(1))])),
    unknownExercises,
  };
}

async function main() {
  const outIndex = process.argv.indexOf("--out");
  const out = outIndex > 0 ? process.argv[outIndex + 1]! : join(tmpdir(), "plan-report.json");

  const meal = await mealReport();
  const workout = await workoutReport();

  console.log(`Meal plans (${meal.cases} cases)`);
  console.log(`  kcal error         mean ${pct(meal.kcalErrorMean)}, max ${pct(meal.kcalErrorMax)}, within ±5%: ${pct(meal.kcalWithin5)}`);
  console.log(`  protein ≥ 95%      ${pct(meal.proteinHitRate)}`);
  console.log(`  carbs within ±12%  ${pct(meal.carbsWithin12)}`);
  console.log(`  fat within ±12%    ${pct(meal.fatWithin12)}`);
  console.log(`  repeated foods     ${pct(meal.plansWithRepeatedFoods)} of plans (not counting grains and oil)`);
  console.log(`  distinct foods     ${meal.distinctFoodsPerPlanMean.toFixed(1)} per plan`);
  console.log(`  p99 time           ${meal.msP99.toFixed(2)} ms`);
  console.log(`  fibre ≥ 90% target ${pct(meal.fiberHitRate)} of days (mean ${meal.fiberPer1000Mean.toFixed(1)} g / 1000 kcal, target 14); over 2x: ${pct(meal.fiberOver2x)}`);
  console.log(`  probiotic food     ${pct(meal.probioticDays)} of days; prebiotic ${pct(meal.prebioticDays)}`);
  console.log(`  micronutrients     ${meal.microsCoveredMean.toFixed(1)} of 14 with a good source per day`);
  console.log(`  energy density     ${Object.entries(meal.energyDensityMean).map(([g, d]) => `${g} ${d}`).join(", ")} kcal/g`);
  console.log(`  meals (not snacks) texture contrast ${pct(meal.mealsWithTextureContrast)}, crunch ${pct(meal.mealsWithCrunch)}, 3+ flavors ${pct(meal.mealsWith3Flavors)}`);
  console.log(`  distinct meal names (cuisine × meal type):`);
  for (const [key, n] of Object.entries(meal.distinctMealNames)) console.log(`    ${key.padEnd(28)} ${n}`);
  console.log(`Workout plans (${workout.cases} cases)`);
  console.log(`  session minutes    mean ${workout.sessionMinutesMean.toFixed(1)}, max ${workout.sessionMinutesMax.toFixed(1)}`);
  console.log(`  weekly sets (mean) ${Object.entries(workout.weeklySetsMean).map(([m, n]) => `${m} ${n}`).join(", ")}`);
  if (workout.unknownExercises > 0) console.log(`  exercises not in the library: ${workout.unknownExercises}`);

  writeFileSync(out, JSON.stringify({ meal, workout }, null, 2));
  console.log(`\nWrote ${out}`);
}

await main();
