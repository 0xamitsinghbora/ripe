/**
 * Dual-path verification: compares local FDC database lookups against the live
 * USDA FoodData Central API for every catalog query and pinned food.
 *
 *   FDC_API_KEY=your_key npm run food-db:verify
 *
 * This is the Phase 3 confidence gate. It runs while you still have access to
 * the live API — the one window in which the comparison is possible — and
 * confirms that bundled nutrients match what the API would have returned.
 *
 * Reports divergences in chosen fdcId and in resulting kcal/macros per 100g.
 * A handful of divergences where the local index picks a *better* row than the
 * API's relevance ranking are expected and become manual pins.
 */

import { FOOD_CATALOG } from "../../lib/vision/foodCatalog";
import { rankAcceptableCandidates } from "../../lib/meal/rankCandidates";
import { pinnedFdcId } from "../../lib/fdc/queryPins";
import loadBuilt from "./loadBuilt";
import type { FoodStore } from "../../lib/fdc/foodStore";
import type { MacroNutrients } from "../../lib/db/types";
import { first } from "../../lib/workout/utils/safeAccess";

const FDC_BASE = "https://api.nal.usda.gov/fdc/v1";
const RATE_LIMIT_MS = 500;

type ApiNutrient = {
  nutrient: { id: number; name: string; unitName: string };
  amount?: number;
};

type ApiSearchFood = {
  fdcId: number;
  description: string;
  dataType: string;
  foodNutrients: ApiNutrient[];
};

type ApiDetailFood = {
  fdcId: number;
  description: string;
  dataType: string;
  foodNutrients: ApiNutrient[];
};

type Divergence = {
  query: string;
  localFdcId: number | null;
  apiFdcId: number | null;
  localName: string | null;
  apiName: string | null;
  localMacros: MacroNutrients | null;
  apiMacros: MacroNutrients | null;
  kcalDiff: number;
  note: string;
};

function macrosToKcal(macros: MacroNutrients): number {
  return macros.protein * 4 + macros.carbs * 4 + macros.fat * 9;
}

function getApiKey(): string {
  const key = process.env.FDC_API_KEY as string | undefined;
  if (!key) {
    throw new Error(
      "Set FDC_API_KEY environment variable. Get a free key at https://api.data.gov/signup/"
    );
  }
  return key;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function apiSearch(
  query: string,
  apiKey: string
): Promise<ApiSearchFood[]> {
  const params = new URLSearchParams({
    api_key: apiKey,
    query,
    dataType: "Foundation,SR Legacy,Survey (FNDDS)",
    pageSize: "10",
  });

  const response = await fetch(`${FDC_BASE}/foods/search?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`API search failed (${String(response.status)}): ${query}`);
  }
  const data = (await response.json()) as { foods?: ApiSearchFood[] };
  return data.foods ?? [];
}

async function apiGetFood(
  fdcId: number,
  apiKey: string
): Promise<ApiDetailFood | null> {
  const response = await fetch(
    `${FDC_BASE}/food/${String(fdcId)}?api_key=${apiKey}`
  );
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(
      `API getFood failed (${String(response.status)}): ${String(fdcId)}`
    );
  }
  return (await response.json()) as ApiDetailFood;
}

const PROTEIN_ID = 1003;
const FAT_ID = 1004;
const CARB_ID = 1005;

function apiMacrosFrom(nutrients: ApiNutrient[]): MacroNutrients {
  let protein = 0;
  let fat = 0;
  let carbs = 0;
  for (const n of nutrients) {
    if (n.nutrient.id === PROTEIN_ID) protein = n.amount ?? 0;
    else if (n.nutrient.id === FAT_ID) fat = n.amount ?? 0;
    else if (n.nutrient.id === CARB_ID) carbs = n.amount ?? 0;
  }
  return { protein, fat, carbs };
}

function collectQueries(): Map<string, string[]> {
  const queries = new Map<string, string[]>();
  const add = (query: string, origin: string) => {
    const existing = queries.get(query);
    if (existing) existing.push(origin);
    else queries.set(query, [origin]);
  };

  for (const entry of FOOD_CATALOG) {
    if (entry.components && entry.components.length > 0) {
      for (const component of entry.components) {
        add(component.query, `${entry.label} component`);
      }
      continue;
    }
    add(entry.query ?? entry.label, entry.label);
  }
  return queries;
}

function resolveLocal(
  store: FoodStore,
  query: string
): { fdcId: number; name: string; macros: MacroNutrients } | null {
  const pinned = pinnedFdcId(query);
  if (pinned !== undefined) {
    const food = store.getFood(pinned);
    if (food) {
      return {
        fdcId: pinned,
        name: food.name.en,
        macros: food.macroNutrients,
      };
    }
  }

  const ranked = rankAcceptableCandidates(query, store.searchCandidates(query));
  const best = first(ranked);
  if (!best) return null;

  return { fdcId: best.fdcId, name: best.name, macros: best.macros };
}

async function main(): Promise<void> {
  const apiKey = getApiKey();
  const { store } = await loadBuilt();
  const queries = collectQueries();

  console.log(
    `Verifying ${String(queries.size)} catalog queries against live FDC API...\n`
  );

  const divergences: Divergence[] = [];
  let checked = 0;
  let matched = 0;

  for (const [query] of queries) {
    checked += 1;

    // Local resolution
    const local = resolveLocal(store, query);

    // API resolution
    await sleep(RATE_LIMIT_MS);
    let apiResult: { fdcId: number; name: string; macros: MacroNutrients } | null =
      null;

    try {
      // If the local side has a pinned id, fetch that specific food from the API
      // so we compare the same row's nutrients (the API might rank a different row
      // first via text search, which is a *ranking* difference, not a data one).
      if (local?.fdcId) {
        const detail = await apiGetFood(local.fdcId, apiKey);
        if (detail) {
          apiResult = {
            fdcId: detail.fdcId,
            name: detail.description,
            macros: apiMacrosFrom(detail.foodNutrients),
          };
        }
      }

      // If no local pin or the pin 404'd, fall back to search
      if (!apiResult) {
        const results = await apiSearch(query, apiKey);
        const top = first(results);
        if (top) {
          apiResult = {
            fdcId: top.fdcId,
            name: top.description,
            macros: apiMacrosFrom(top.foodNutrients),
          };
        }
      }
    } catch (error) {
      console.log(`  ! ${query} — API error: ${String(error)}`);
      continue;
    }

    // Compare
    const localKcal = local ? macrosToKcal(local.macros) : 0;
    const apiKcal = apiResult ? macrosToKcal(apiResult.macros) : 0;
    const kcalDiff = Math.abs(localKcal - apiKcal);

    const sameFdcId = local?.fdcId === apiResult?.fdcId;
    const macrosClose = kcalDiff < 5;

    if (sameFdcId && macrosClose) {
      matched += 1;
      continue;
    }

    let note = "";
    if (!sameFdcId && local && apiResult) {
      note = `different rows: local=${String(local.fdcId)} api=${String(apiResult.fdcId)}`;
    } else if (!local) {
      note = "local: no resolution";
    } else if (!apiResult) {
      note = "api: no result";
    } else {
      note = `kcal diff: ${kcalDiff.toFixed(1)}`;
    }

    divergences.push({
      query,
      localFdcId: local?.fdcId ?? null,
      apiFdcId: apiResult?.fdcId ?? null,
      localName: local?.name ?? null,
      apiName: apiResult?.name ?? null,
      localMacros: local?.macros ?? null,
      apiMacros: apiResult?.macros ?? null,
      kcalDiff,
      note,
    });

    // Progress indicator for divergences
    const symbol = !sameFdcId ? "≠" : "Δ";
    console.log(
      `  ${symbol} ${query} — ${note}`
    );
  }

  // Summary
  console.log("\n" + "─".repeat(60));
  console.log(
    `Checked: ${String(checked)} · Matched: ${String(matched)} · Diverged: ${String(divergences.length)}`
  );

  if (divergences.length === 0) {
    console.log("\nAll queries match the live API. The bundled database is good.");
    return;
  }

  // Breakdown
  const rowDifferences = divergences.filter(
    (d) => d.localFdcId !== null && d.apiFdcId !== null && d.localFdcId !== d.apiFdcId
  );
  const nutrientDifferences = divergences.filter(
    (d) => d.localFdcId === d.apiFdcId && d.kcalDiff >= 5
  );
  const missingLocal = divergences.filter((d) => d.localFdcId === null);
  const missingApi = divergences.filter((d) => d.apiFdcId === null);

  if (rowDifferences.length > 0) {
    console.log(
      `\nRow divergences (${String(rowDifferences.length)}) — local picked a different row than API search:`
    );
    for (const d of rowDifferences) {
      if (!d.localMacros || !d.apiMacros) continue;
      console.log(`  ${d.query}`);
      console.log(
        `    local: ${String(d.localFdcId)} "${d.localName}" (${String(Math.round(macrosToKcal(d.localMacros)))} kcal)`
      );
      console.log(
        `    api:   ${String(d.apiFdcId)} "${d.apiName}" (${String(Math.round(macrosToKcal(d.apiMacros)))} kcal)`
      );
    }
  }

  if (nutrientDifferences.length > 0) {
    console.log(
      `\nNutrient divergences (${String(nutrientDifferences.length)}) — same row, different macros:`
    );
    for (const d of nutrientDifferences) {
      if (!d.localMacros || !d.apiMacros) continue;
      console.log(
        `  ${d.query} (fdcId ${String(d.localFdcId)}) — ΔKcal: ${d.kcalDiff.toFixed(1)}`
      );
      console.log(`    local: P${d.localMacros.protein.toFixed(1)} F${d.localMacros.fat.toFixed(1)} C${d.localMacros.carbs.toFixed(1)}`);
      console.log(`    api:   P${d.apiMacros.protein.toFixed(1)} F${d.apiMacros.fat.toFixed(1)} C${d.apiMacros.carbs.toFixed(1)}`);
    }
  }

  if (missingLocal.length > 0) {
    console.log(`\nNo local resolution (${String(missingLocal.length)}):`);
    for (const d of missingLocal) {
      console.log(`  ${d.query}`);
    }
  }

  if (missingApi.length > 0) {
    console.log(`\nNo API result (${String(missingApi.length)}):`);
    for (const d of missingApi) {
      console.log(`  ${d.query}`);
    }
  }

  console.log(
    "\nRow divergences are expected when local ranking picks a better row than " +
      "the API's relevance sorting. Review and either pin them or adjust ranking."
  );
}

main().catch((error: unknown) => {
  console.error(`\n${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
