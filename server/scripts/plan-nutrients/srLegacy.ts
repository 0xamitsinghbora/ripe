/**
 * Reads the USDA SR Legacy archive into memory: every food's description and
 * the nutrients plan foods track (see `PLAN_NUTRIENT_IDS`), per 100 g.
 *
 * SR Legacy, not Foundation or FNDDS: it is the only FDC dataset with
 * complete amino acid, fatty acid, B vitamin and trace mineral columns for
 * nearly every row.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PlanNutrientKey } from "../../../shared/plans/nutrients";
import { columnIndexes, forEachCsvRecord } from "../food-db/csv";
import { DATASET_SOURCES } from "../food-db/sources";
import { findZipEntry, readZipEntries, readZipEntry } from "../food-db/zip";

/** FDC nutrient ids (SR Legacy uses FDC's own ids) for the tracked keys, in the units `PLAN_NUTRIENTS` declares. */
/**
 * Worked out by build.ts (and extras.ts) rather than read straight from a
 * row: SR Legacy has no added sugar, starch for under half its foods, and the
 * sugars, fibre fractions, prebiotic fibres and iodine for few (see EXTRA_IDS).
 */
export type DerivedNutrientKey =
  | "addedSugar"
  | "starch"
  | "sucrose"
  | "glucose"
  | "fructose"
  | "lactose"
  | "maltose"
  | "galactose"
  | "solubleFiber"
  | "insolubleFiber"
  | "inulin"
  | "gos"
  | "resistantStarch"
  | "betaGlucan"
  | "iodine";

/** FDC ids read where a food has them, for extras.ts to use or fill in. */
export const EXTRA_IDS = {
  sucrose: 1010,
  glucose: 1011,
  fructose: 1012,
  lactose: 1013,
  maltose: 1014,
  galactose: 1075,
  solubleFiber: 1082,
  insolubleFiber: 1084,
  iodine: 1100,
  resistantStarch: 1071,
  betaGlucan: 2058,
  inulin: 1403,
  raffinose: 1076,
  stachyose: 1077,
  verbascose: 2063,
} as const;
export type ExtraKey = keyof typeof EXTRA_IDS;

export const PLAN_NUTRIENT_IDS: Record<Exclude<PlanNutrientKey, DerivedNutrientKey> | "protein" | "fat" | "carbs" | "fiber", number> = {
  protein: 1003,
  fat: 1004,
  carbs: 1005,
  fiber: 1079,
  sugar: 2000,
  sodium: 1093,
  caffeine: 1057,
  water: 1051,
  sfa: 1258,
  mufa: 1292,
  pufa: 1293,
  trans: 1257,
  cholesterol: 1253,
  omega6: 1269,
  ala: 1270,
  epa: 1278,
  dha: 1272,
  histidine: 1221,
  isoleucine: 1212,
  leucine: 1213,
  lysine: 1214,
  methionine: 1215,
  cystine: 1216,
  phenylalanine: 1217,
  tyrosine: 1218,
  threonine: 1211,
  tryptophan: 1210,
  valine: 1219,
  vitA: 1106,
  vitD: 1114,
  vitE: 1109,
  vitK: 1185,
  vitC: 1162,
  thiamin: 1165,
  riboflavin: 1166,
  niacin: 1167,
  pantothenic: 1170,
  b6: 1175,
  folate: 1190,
  b12: 1178,
  choline: 1180,
  calcium: 1087,
  iron: 1089,
  magnesium: 1090,
  phosphorus: 1091,
  potassium: 1092,
  zinc: 1095,
  copper: 1098,
  manganese: 1101,
  selenium: 1103,
};

export type SrFood = {
  fdcId: number;
  description: string;
  /** Per 100 g; a key is absent when SR Legacy has no value for it. */
  nutrients: Partial<Record<keyof typeof PLAN_NUTRIENT_IDS, number>>;
  /** EXTRA_IDS values the food has. */
  extra: Partial<Record<ExtraKey, number>>;
};

export function loadSrLegacy(cacheDirectory: string): Promise<Map<string, SrFood>> {
  return loadFdc(cacheDirectory, "srLegacy");
}

/** Foundation Foods: the dataset's own foods (not its lab samples), for values SR Legacy lacks. */
export function loadFoundation(cacheDirectory: string): Promise<Map<string, SrFood>> {
  return loadFdc(cacheDirectory, "foundation");
}

async function loadFdc(cacheDirectory: string, dataset: "srLegacy" | "foundation"): Promise<Map<string, SrFood>> {
  const source = DATASET_SOURCES.find((s) => s.key === dataset)!;
  const archive = await readFile(path.join(cacheDirectory, path.basename(new URL(source.url).pathname)));
  const entries = readZipEntries(archive);
  const entry = (name: string) => {
    const found = findZipEntry(entries, name);
    if (!found) throw new Error(`${source.label} archive has no ${name}`);
    return readZipEntry(archive, found);
  };

  let keep: Set<number> | null = null;
  if (dataset === "foundation") {
    const ids = new Set<number>();
    let cols: Record<"fdc_id", number> | null = null;
    forEachCsvRecord(entry("foundation_food.csv"), (fields) => {
      if (!cols) {
        cols = columnIndexes(fields, ["fdc_id"], "foundation_food.csv");
        return;
      }
      ids.add(Number(fields[cols.fdc_id]));
    });
    keep = ids;
  }

  const byId = new Map<number, SrFood>();
  let foodCols: Record<"fdc_id" | "description", number> | null = null;
  forEachCsvRecord(entry("food.csv"), (fields) => {
    if (!foodCols) {
      foodCols = columnIndexes(fields, ["fdc_id", "description"], "food.csv");
      return;
    }
    const fdcId = Number(fields[foodCols.fdc_id]);
    if (keep && !keep.has(fdcId)) return;
    byId.set(fdcId, { fdcId, description: fields[foodCols.description]!.trim(), nutrients: {}, extra: {} });
  });

  const keyById = new Map<number, keyof typeof PLAN_NUTRIENT_IDS>(
    Object.entries(PLAN_NUTRIENT_IDS).map(([key, id]) => [id, key as keyof typeof PLAN_NUTRIENT_IDS])
  );
  const extraById = new Map<number, ExtraKey>(Object.entries(EXTRA_IDS).map(([key, id]) => [id, key as ExtraKey]));
  let nCols: Record<"fdc_id" | "nutrient_id" | "amount", number> | null = null;
  forEachCsvRecord(entry("food_nutrient.csv"), (fields) => {
    if (!nCols) {
      nCols = columnIndexes(fields, ["fdc_id", "nutrient_id", "amount"], "food_nutrient.csv");
      return;
    }
    const id = Number(fields[nCols.nutrient_id]);
    const key = keyById.get(id);
    const extra = extraById.get(id);
    if (!key && !extra) return;
    const food = byId.get(Number(fields[nCols.fdc_id]));
    const amount = Number(fields[nCols.amount]);
    if (!food || !Number.isFinite(amount)) return;
    if (key) food.nutrients[key] = amount;
    if (extra) food.extra[extra] = amount;
  });

  const byDescription = new Map<string, SrFood>();
  for (const food of byId.values()) byDescription.set(food.description, food);
  return byDescription;
}
