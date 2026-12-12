/**
 * Inspects the built database from the command line.
 *
 *   npm run food-db:inspect -- "chicken breast, raw"
 *   npm run food-db:inspect -- 170379
 *
 * Runs the real retrieval and ranking path, so what it prints is what the meal
 * pipeline would resolve for that query.
 */

import { deriveMacros } from "../../src/food/fdc/nutrientSpec";
import getFoodMacros from "../../../shared/nutrition/getFoodMacros";
import getFoodNutrients from "../../../shared/nutrition/getFoodNutrients";
import { rankAcceptableCandidates } from "../../src/food/meal/rankCandidates";
import computeHealthScore from "../../../shared/nutrition/computeHealthScore";
import loadBuilt from "./loadBuilt";
import { first } from "../../src/lib/safeAccess";

function printFood(store: Awaited<ReturnType<typeof loadBuilt>>["store"], fdcId: number): void {
  const food = store.getFood(fdcId);
  if (!food) {
    console.log(`  fdcId ${String(fdcId)} is not in the bundle`);
    return;
  }

  const macros = getFoodMacros(food);
  const nutrients = getFoodNutrients(food);
  const score = computeHealthScore(food.nutrients, food.macroNutrients);

  console.log(`\n  ${food.name.en}`);
  console.log(
    `  fdcId ${String(food.identity.id)} · ${
      food.identity.source === "fdc" ? food.identity.dataType : ""
    } · ${food.category?.en ?? "no category"}`
  );
  console.log(
    `  per 100 g: ${macros.calories.toFixed(0)} kcal · P ${macros.protein.toFixed(
      1
    )} · F ${macros.fat.toFixed(1)} · C ${macros.carbs.toFixed(1)} · health ${String(score)}`
  );
  console.log(
    `  fiber ${nutrients.carbs.fiber.toFixed(1)} g · sugar ${nutrients.carbs.sugar.toFixed(
      1
    )} g · sodium ${(nutrients.minerals.sodium * 1000).toFixed(0)} mg · vit C ${(
      nutrients.vitamins.c * 1000
    ).toFixed(1)} mg · iron ${(nutrients.minerals.iron * 1000).toFixed(2)} mg`
  );
}

async function main(): Promise<void> {
  const query = process.argv.slice(2).join(" ").trim();
  if (query.length === 0) {
    throw new Error('Usage: npm run food-db:inspect -- "chicken breast, raw"');
  }

  const { store, index } = await loadBuilt();
  console.log(
    `${String(store.foodCount)} foods · built ${index.builtAt} · releases ${JSON.stringify(
      index.releases
    )}`
  );

  if (/^\d+$/.test(query)) {
    printFood(store, Number(query));
    return;
  }

  const candidates = store.searchCandidates(query);
  const ranked = rankAcceptableCandidates(query, candidates);

  console.log(
    `\nQuery "${query}" · ${String(candidates.length)} retrieved · ${String(
      ranked.length
    )} above the score floor`
  );

  ranked.slice(0, 8).forEach((candidate, position) => {
    const macros = deriveMacros({
      protein: candidate.macros.protein,
      totalLipidFat: candidate.macros.fat,
      carbohydrateByDifference: candidate.macros.carbs,
    });
    console.log(
      `  ${position === 0 ? "→" : " "} ${candidate.score.toFixed(3)}  ${String(
        candidate.fdcId
      ).padEnd(8)} ${candidate.dataType.padEnd(16)} ${candidate.name}` +
        `  [P ${macros.protein.toFixed(1)} F ${macros.fat.toFixed(1)} C ${macros.carbs.toFixed(1)}]`
    );
  });

  const best = first(ranked);
  if (best) printFood(store, best.fdcId);
}

main().catch((error: unknown) => {
  console.error(`\n${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
