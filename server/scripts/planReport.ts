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
import { EXERCISE_LIBRARY, MAJOR_MUSCLES } from "../../shared/planning/exerciseLibrary";
import { INDIAN_FOOD_DATABASE } from "../../shared/plans/regionalDatabases";
import { generateMealPlan } from "../src/plans/mealPlan";
import { generateWorkoutPlan } from "../src/plans/workoutPlan";
import { mealMatrix, weekMatrix, workoutMatrix } from "../test/planMatrix";
import { dailyBudgetInr, MAX_WEEK_REPEATS, repeatsFreely, TIME_SLACK, TOLERANCE } from "../../shared/planning/mealEngine";

const kcalOf = (m: { protein: number; carbs: number; fat: number }) => m.protein * 4 + m.carbs * 4 + m.fat * 9;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

function mealReport() {
  const kcalErrors: number[] = [];
  const carbErrors: number[] = [];
  const fatErrors: number[] = [];
  let proteinHits = 0;
  let dayHits = 0;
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
  type Bucket = { cases: number; misses: number };
  const bump = (map: Map<string, Bucket>, key: string, miss: boolean) => {
    const b = map.get(key) ?? { cases: 0, misses: 0 };
    b.cases++;
    if (miss) b.misses++;
    map.set(key, b);
  };
  const byCuisine = new Map<string, Bucket>();
  const byDiet = new Map<string, Bucket>();
  const byGoal = new Map<string, Bucket>();
  const byCell = new Map<string, Bucket>();
  const byBudget = new Map<string, { cases: number; overBudget: number; dailyCostSum: number; budgetMonthly: number }>();
  const FOCUS_MICROS = ["iron", "b12", "calcium", "vitD"] as const;
  const byIndianMicros = new Map<
    string,
    { cases: number; goodSource: Record<(typeof FOCUS_MICROS)[number], number>; targetMet: Record<(typeof FOCUS_MICROS)[number], number> }
  >();
  const cases = mealMatrix();

  for (const request of cases) {
    const start = performance.now();
    const plan: DietPlan = generateMealPlan(request);
    times.push(performance.now() - start);
    // The matrix asks for one day per case; the week has its own report below.
    const day = plan.days[0];
    const target = plan.targetMacros!;
    const targetKcal = kcalOf(target);
    kcalErrors.push(Math.abs(day.totalCalories - targetKcal) / targetKcal);
    carbErrors.push(Math.abs(day.totalMacros.carbs - target.carbs) / target.carbs);
    fatErrors.push(Math.abs(day.totalMacros.fat - target.fat) / target.fat);
    const proteinIn = day.totalMacros.protein >= target.protein * TOLERANCE.proteinFloor && day.totalMacros.protein <= target.protein * TOLERANCE.proteinCeiling;
    if (proteinIn) proteinHits++;
    const hit = inRange(day, target);
    if (hit) dayHits++;
    const diet = request.dietaryPreference === "veg" ? "vegetarian" : request.dietaryPreference;
    const goal = request.profile?.goal ?? "maintain";
    bump(byCuisine, request.culinaryPreference ?? "auto", !hit);
    bump(byDiet, `${diet}${request.fast ? ` (${request.fast})` : ""}`, !hit);
    bump(byGoal, goal, !hit);
    bump(byCell, `${request.culinaryPreference} ${diet} ${goal}${request.fast ? ` ${request.fast}` : ""}`, !hit);
    if (request.locale.isIndianRegion && !request.fast) {
      const tier = request.monthlyBudget;
      const kcal = request.targetCalories ?? 2000;
      const key = `${tier}:${kcal}`;
      const dailyCost = day.meals.reduce(
        (sum, m) => sum + m.foods.reduce((s, f) => s + (f.grams / 100) * (FOODS.get(f.name)?.costPer100g ?? 0), 0),
        0,
      );
      const b = byBudget.get(key) ?? { cases: 0, overBudget: 0, dailyCostSum: 0, budgetMonthly: Math.round((dailyBudgetInr(tier) ?? 0) * 30) };
      b.cases++;
      b.dailyCostSum += dailyCost;
      if (plan.budgetAnalysis?.overBudget) b.overBudget++;
      byBudget.set(key, b);
    }

    const foods = day.meals.flatMap((m) => m.foods.map((f) => f.name));
    distinctFoods.push(new Set(foods).size);
    // Grains and cooking oil are normal at more than one meal.
    const nonStaples = day.meals.flatMap((m) =>
      m.foods.filter((f) => f.aisle !== "grain" && !(f.aisle === "fat" && f.macros.fat >= f.grams * 0.9)).map((f) => f.name)
    );
    if (new Set(nonStaples).size < nonStaples.length) plansWithRepeats++;
    const n = day.nutrition!;
    if (n.fiber >= n.fiberTarget * 0.9) fiberHits++;
    if (n.fiber > n.fiberTarget * 2) fiberExcess++;
    fiberPer1000.push((n.fiber * 1000) / day.totalCalories);
    if (n.probiotics.length > 0) probioticDays++;
    if (n.prebiotics.length > 0) prebioticDays++;
    microsCovered.push(n.richIn.length);
    if (request.culinaryPreference === "indian" && !request.fast) {
      const mEntry = byIndianMicros.get(diet) ?? {
        cases: 0,
        goodSource: { iron: 0, b12: 0, calcium: 0, vitD: 0 },
        targetMet: { iron: 0, b12: 0, calcium: 0, vitD: 0 },
      };
      mEntry.cases++;
      for (const mk of FOCUS_MICROS) {
        const hasFood = day.meals.some((m) => m.foods.some((f) => FOODS.get(f.name)?.profile.richIn.includes(mk)));
        if (hasFood || n.richIn.includes(mk)) mEntry.goodSource[mk]++;
        const min = n.nutrientTargets?.[mk]?.min;
        const val = n.nutrients?.[mk];
        if (min !== undefined && val !== undefined && val >= min) mEntry.targetMet[mk]++;
      }
      byIndianMicros.set(diet, mEntry);
    }
    density[plan.goal!].push(n.energyDensity);
    for (const meal of day.meals) {
      if (meal.mealType === "snack") continue;
      mainMeals++;
      const textures = meal.textures ?? [];
      // Contrast: two textures that eat differently, not just "soft" and "tender".
      const groups = new Set(textures.map((t) => (t === "crispy" || t === "crunchy" ? "crisp" : t === "creamy" || t === "liquid" ? "creamy" : t === "juicy" ? "juicy" : "soft")));
      if (groups.size >= 2) textureContrast++;
      if (textures.includes("crispy") || textures.includes("crunchy")) crispMeals++;
      if ((meal.flavors ?? []).length >= 3) flavorful++;
    }
    for (const meal of day.meals) {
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
    kcalWithin: kcalErrors.filter((e) => e <= TOLERANCE.kcal).length / cases.length,
    dayHitRate: dayHits / cases.length,
    proteinHitRate: proteinHits / cases.length,
    carbsWithin: carbErrors.filter((e) => e <= TOLERANCE.carbs).length / cases.length,
    fatWithin: fatErrors.filter((e) => e <= TOLERANCE.fat).length / cases.length,
    plansWithRepeatedFoods: plansWithRepeats / cases.length,
    distinctFoodsPerPlanMean: mean(distinctFoods),
    distinctMealNames: Object.fromEntries([...names].map(([k, v]) => [k, v.size]).sort()),
    missBreakdown: {
      byCuisine: Object.fromEntries([...byCuisine].sort(([a], [b]) => a.localeCompare(b))),
      byDiet: Object.fromEntries([...byDiet].sort(([a], [b]) => a.localeCompare(b))),
      byGoal: Object.fromEntries([...byGoal].sort(([a], [b]) => a.localeCompare(b))),
      topCells: [...byCell.entries()]
        .filter(([, v]) => v.misses > 0)
        .sort((a, b) => b[1].misses - a[1].misses || a[0].localeCompare(b[0]))
        .map(([cell, v]) => ({ cell, ...v })),
    },
    indianBudgetTable: [...byBudget.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, v]) => {
        const [tier, kcal] = key.split(":");
        const avgDailyCost = v.dailyCostSum / v.cases;
        return {
          tier,
          kcal: Number(kcal),
          cases: v.cases,
          avgDailyCost: Number(avgDailyCost.toFixed(1)),
          avgMonthlyCost: Math.round(avgDailyCost * 30),
          budgetMonthly: v.budgetMonthly,
          overBudgetRate: v.overBudget / v.cases,
        };
      }),
    indianMicroCoverage: Object.fromEntries(
      [...byIndianMicros.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([d, v]) => [
          d,
          Object.fromEntries(
            FOCUS_MICROS.map((mk) => [
              mk,
              { goodSourceRate: v.goodSource[mk] / v.cases, targetMetRate: v.targetMet[mk] / v.cases },
            ]),
          ),
        ]),
    ),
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

/** A day inside every macro range (TOLERANCE): calories, protein, carbs and fat. */
type MacroGrams = { protein: number; carbs: number; fat: number };
function inRange(day: { totalMacros: MacroGrams }, target: MacroGrams): boolean {
  const kcal = kcalOf(day.totalMacros);
  const t = kcalOf(target);
  const { protein, carbs, fat } = day.totalMacros;
  return (
    Math.abs(kcal - t) / t <= TOLERANCE.kcal &&
    protein >= target.protein * TOLERANCE.proteinFloor &&
    protein <= target.protein * TOLERANCE.proteinCeiling &&
    Math.abs(carbs - target.carbs) / target.carbs <= TOLERANCE.carbs &&
    Math.abs(fat - target.fat) / target.fat <= TOLERANCE.fat
  );
}

/** Plain roti, rice, oil, fruit, chai and curd may come back daily; anything else is a dish. */
const FOODS = new Map(INDIAN_FOOD_DATABASE.map((f) => [f.name, f]));
const isDish = (name: string) => {
  const food = FOODS.get(name);
  return food !== undefined && !repeatsFreely(food);
};

/** Week plans: per-day accuracy, variety across days, cooking time, leftovers and mess meals. */
function weekReport() {
  const cases = weekMatrix();
  let days = 0;
  let dayHits = 0;
  let overRepeat = 0;
  let sameSlotRuns = 0;
  const distinctDishes: number[] = [];
  const shoppingItems: number[] = [];
  let timed = 0;
  let overTime = 0;
  const weekdayMinutes: number[] = [];
  const leftovers: number[] = [];
  let messMeals = 0;
  let messCarries = 0;
  const times: number[] = [];

  for (const { request } of cases) {
    const start = performance.now();
    const plan = generateMealPlan(request);
    times.push(performance.now() - start);
    const target = plan.targetMacros!;
    const counts = new Map<string, number>();
    plan.days.forEach((day, weekday) => {
      days++;
      if (inRange(day, target)) dayHits++;
      const yesterday = plan.days[(weekday + 6) % 7];
      day.meals.forEach((meal, slot) => {
        for (const f of meal.foods) {
          if (!isDish(f.name) || f.leftover) continue;
          counts.set(f.name, (counts.get(f.name) ?? 0) + 1);
          if (yesterday.meals[slot]?.foods.some((y) => y.name === f.name && !y.leftover)) sameSlotRuns++;
        }
        const limits = request.profile?.cookingMinutes;
        const weekend = weekday === 0 || weekday === 6;
        const limit = meal.mealType === "snack" ? undefined : weekend ? limits?.weekend : limits?.weekday;
        if (limit !== undefined && !meal.cook) {
          timed++;
          if ((meal.minutes?.active ?? 0) > limit * TIME_SLACK) overTime++;
        }
        if (!weekend && meal.mealType !== "snack" && !meal.cook) weekdayMinutes.push(meal.minutes?.active ?? 0);
        if (meal.cook === "mess" || meal.cook === "tiffin") {
          messMeals++;
          if (meal.foods.some((f) => f.carry)) messCarries++;
        }
      });
    });
    if ([...counts.values()].some((n) => n > MAX_WEEK_REPEATS)) overRepeat++;
    distinctDishes.push(counts.size);
    shoppingItems.push(new Set(plan.days.flatMap((d) => d.meals.flatMap((m) => m.foods.map((f) => f.name)))).size);
    const lunchSelf = !request.profile?.mealCooks?.lunch;
    if (lunchSelf) leftovers.push(plan.days.flatMap((d) => d.meals.flatMap((m) => m.foods)).filter((f) => f.leftover).length);
  }
  times.sort((a, b) => a - b);
  return {
    cases: cases.length,
    dayHitRate: dayHits / days,
    weeksOverRepeat: overRepeat / cases.length,
    sameSlotRuns,
    distinctDishesMean: mean(distinctDishes),
    shoppingItemsMean: mean(shoppingItems),
    timedMeals: timed,
    overTimeRate: timed ? overTime / timed : 0,
    weekdayActiveMinutesMean: mean(weekdayMinutes),
    leftoversPerWeekMean: mean(leftovers),
    weeksWith3Leftovers: leftovers.filter((n) => n >= 3).length / Math.max(1, leftovers.length),
    messCarryRate: messMeals ? messCarries / messMeals : 0,
    msP99: times[Math.floor(times.length * 0.99)] ?? 0,
  };
}

function workoutReport() {
  const byName = new Map(EXERCISE_LIBRARY.map((e) => [e.name, e]));
  const sessionMinutes: number[] = [];
  const sets: Record<string, number[]> = Object.fromEntries(MAJOR_MUSCLES.map((m) => [m, []]));
  let unknownExercises = 0;
  const cases = workoutMatrix();

  for (const { request } of cases) {
    const plan = generateWorkoutPlan(request);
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
        for (const m of lib.primary) if (m in totals) totals[m] += ex.sets;
        for (const m of lib.secondary) if (m in totals) totals[m] += ex.sets * 0.5;
      }
      sessionMinutes.push(seconds / 60);
    }
    for (const m of MAJOR_MUSCLES) sets[m].push(totals[m]);
  }

  return {
    cases: cases.length,
    sessionMinutesMean: mean(sessionMinutes),
    sessionMinutesMax: Math.max(...sessionMinutes),
    weeklySetsMean: Object.fromEntries(MAJOR_MUSCLES.map((m) => [m, Number(mean(sets[m]).toFixed(1))])),
    unknownExercises,
  };
}

function main() {
  const outIndex = process.argv.indexOf("--out");
  const out = outIndex > 0 ? process.argv[outIndex + 1] : join(tmpdir(), "plan-report.json");

  const meal = mealReport();
  const week = weekReport();
  const workout = workoutReport();

  console.log(`Meal plans (${meal.cases} cases)`);
  console.log(`  kcal error         mean ${pct(meal.kcalErrorMean)}, max ${pct(meal.kcalErrorMax)}, within ±${pct(TOLERANCE.kcal)}: ${pct(meal.kcalWithin)}`);
  console.log(`  day in all ranges  ${pct(meal.dayHitRate)}`);
  console.log(`  protein ${pct(TOLERANCE.proteinFloor)}-${pct(TOLERANCE.proteinCeiling)}  ${pct(meal.proteinHitRate)}`);
  console.log(`  carbs within ±${pct(TOLERANCE.carbs)} ${pct(meal.carbsWithin)}`);
  console.log(`  fat within ±${pct(TOLERANCE.fat)}   ${pct(meal.fatWithin)}`);
  console.log(`  repeated foods     ${pct(meal.plansWithRepeatedFoods)} of plans (not counting grains and oil)`);
  console.log(`  distinct foods     ${meal.distinctFoodsPerPlanMean.toFixed(1)} per plan`);
  console.log(`  p99 time           ${meal.msP99.toFixed(2)} ms`);
  console.log(`  fibre ≥ 90% target ${pct(meal.fiberHitRate)} of days (mean ${meal.fiberPer1000Mean.toFixed(1)} g / 1000 kcal, target 14); over 2x: ${pct(meal.fiberOver2x)}`);
  console.log(`  probiotic food     ${pct(meal.probioticDays)} of days; prebiotic ${pct(meal.prebioticDays)}`);
  console.log(`  micronutrients     ${meal.microsCoveredMean.toFixed(1)} of 14 with a good source per day`);
  console.log(`  energy density     ${Object.entries(meal.energyDensityMean).map(([g, d]) => `${g} ${d}`).join(", ")} kcal/g`);
  console.log(`  meals (not snacks) texture contrast ${pct(meal.mealsWithTextureContrast)}, crunch ${pct(meal.mealsWithCrunch)}, 3+ flavors ${pct(meal.mealsWith3Flavors)}`);
  console.log(`  distinct meal names (cuisine × meal type):`);
  for (const [key, n] of Object.entries(meal.distinctMealNames)) console.log(`    ${key.padEnd(28)} ${String(n)}`);
  const printMisses = (label: string, rows: Record<string, { cases: number; misses: number }>) => {
    console.log(`  macro misses by ${label}:`);
    for (const [k, v] of Object.entries(rows)) {
      console.log(`    ${k.padEnd(24)} ${String(v.misses).padStart(4)}/${String(v.cases).padEnd(4)} (${pct(v.misses / v.cases)})`);
    }
  };
  printMisses("cuisine", meal.missBreakdown.byCuisine);
  printMisses("diet", meal.missBreakdown.byDiet);
  printMisses("goal", meal.missBreakdown.byGoal);
  console.log(`  top miss cells (cuisine × diet × goal):`);
  for (const c of meal.missBreakdown.topCells.slice(0, 15)) {
    console.log(`    ${c.cell.padEnd(36)} ${String(c.misses).padStart(3)}/${c.cases} (${pct(c.misses / c.cases)})`);
  }
  console.log(`  Indian cost vs budget (tier × kcal):`);
  for (const row of meal.indianBudgetTable) {
    console.log(
      `    ${row.tier.padEnd(9)} ${String(row.kcal).padStart(4)} kcal  avg ₹${row.avgDailyCost.toFixed(1)}/d (₹${row.avgMonthlyCost}/mo vs ₹${row.budgetMonthly})  overBudget ${pct(row.overBudgetRate)}`,
    );
  }
  console.log(`  Indian focus micronutrients by diet (good source / 100% target):`);
  for (const [diet, cov] of Object.entries(meal.indianMicroCoverage)) {
    const cols = (["iron", "b12", "calcium", "vitD"] as const)
      .map((k) => `${k} ${pct(cov[k].goodSourceRate)}/${pct(cov[k].targetMetRate)}`)
      .join("  ");
    console.log(`    ${diet.padEnd(13)} ${cols}`);
  }
  console.log(`Week plans (${week.cases} Indian weeks)`);
  console.log(`  days within limits ${pct(week.dayHitRate)} (TOLERANCE ranges)`);
  console.log(`  variety            ${week.distinctDishesMean.toFixed(1)} distinct dishes a week; weeks with a dish > ${MAX_WEEK_REPEATS}x: ${pct(week.weeksOverRepeat)}; same slot two days running: ${week.sameSlotRuns}`);
  console.log(`  shopping           ${week.shoppingItemsMean.toFixed(1)} distinct foods a week`);
  console.log(`  cooking time       ${pct(week.overTimeRate)} of ${week.timedMeals} timed meals over the limit (+${Math.round((TIME_SLACK - 1) * 100)}%); weekday meals mean ${week.weekdayActiveMinutesMean.toFixed(1)} min hands-on`);
  console.log(`  leftovers          ${week.leftoversPerWeekMean.toFixed(1)} a week (own lunch); weeks with 3+: ${pct(week.weeksWith3Leftovers)}`);
  console.log(`  mess meals         ${pct(week.messCarryRate)} with a protein from home`);
  console.log(`  p99 time           ${week.msP99.toFixed(0)} ms a week`);
  console.log(`Workout plans (${workout.cases} cases)`);
  console.log(`  session minutes    mean ${workout.sessionMinutesMean.toFixed(1)}, max ${workout.sessionMinutesMax.toFixed(1)}`);
  console.log(`  weekly sets (mean) ${Object.entries(workout.weeklySetsMean).map(([m, n]) => `${m} ${n}`).join(", ")}`);
  if (workout.unknownExercises > 0) console.log(`  exercises not in the library: ${workout.unknownExercises}`);

  writeFileSync(out, JSON.stringify({ meal, week, workout }, null, 2));
  console.log(`\nWrote ${out}`);
}

main();
