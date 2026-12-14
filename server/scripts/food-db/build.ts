/**
 * Builds the bundled FDC food database from USDA's published CSV downloads.
 *
 *   npm run food-db:build                  Foundation + SR Legacy (default)
 *   npm run food-db:build -- --datasets foundation,srLegacy,survey
 *
 * Emits three files into `data/food/`:
 *
 * - `fdc-nutrients.bin`  Float32 nutrient matrix (see src/food/fdc/binary.ts)
 * - `fdc-index.bin`      UTF-8 JSON names, categories and search index
 * - `fdc-manifest.json`  small, human-readable summary for code review
 *
 * The first two are the runtime assets. The manifest is not loaded by the server; it
 * exists so a data refresh shows up as a readable diff instead of two binary
 * blobs.
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  encodeNutrientBlock,
  type EncodableFood,
} from "../../src/food/fdc/binary";
import {
  FDC_INDEX_FORMAT_VERSION,
  type FdcTextIndex,
} from "../../src/food/fdc/indexFormat";
import {
  COLUMN_INDEX_BY_NUTRIENT_ID,
  NUTRIENT_COLUMNS,
  NUTRIENT_COLUMN_COUNT,
  normalizeToGrams,
} from "../../src/food/fdc/nutrientSpec";
import { tokenize } from "../../src/food/fdc/tokenize";
import { ensureArchive } from "./archive";
import { columnIndexes, forEachCsvRecord } from "./csv";
import {
  DATASET_SOURCES,
  FOOD_CATEGORY_CSV,
  FOOD_CSV,
  FOOD_NUTRIENT_CSV,
  NUTRIENT_CSV,
  SUPPORTING_DATA_KEY,
  type DatasetSource,
} from "./sources";
import { findZipEntry, readZipEntries, readZipEntry, type ZipEntry } from "./zip";

const OUTPUT_DIRECTORY = path.join("data", "food");
const NUTRIENT_ASSET = "fdc-nutrients.bin";
const INDEX_ASSET = "fdc-index.bin";
const MANIFEST = "fdc-manifest.json";

type FoodRow = {
  fdcId: number;
  dataType: DatasetSource["dataType"];
  description: string;
  categoryId: number;
  nutrients: Float32Array;
};

// --- Archive helpers --------------------------------------------------------

function requireEntry(entries: ZipEntry[], fileName: string, label: string) {
  const entry = findZipEntry(entries, fileName);
  if (!entry) {
    throw new Error(
      `${label} archive has no ${fileName}. Members: ${entries
        .map((candidate) => candidate.name)
        .join(", ")}`
    );
  }
  return entry;
}

// --- Supporting tables -----------------------------------------------------

/** A stored nutrient column plus the unit its amounts arrive in. */
type NutrientTarget = { column: number; unit: string };

/**
 * Lookup from `food_nutrient.csv`'s nutrient key to a stored column.
 *
 * Keyed both ways because the archives disagree: Foundation and SR Legacy join on
 * FDC's `id`, FNDDS still joins on the legacy `nutrient_nbr`.
 */
type NutrientLookup = {
  byId: Map<number, NutrientTarget>;
  byNumber: Map<number, NutrientTarget>;
};

/** Builds the lookup, restricted to the nutrients we actually store. */
function parseNutrientTable(csv: Buffer): NutrientLookup {
  const byId = new Map<number, NutrientTarget>();
  const byNumber = new Map<number, NutrientTarget>();
  let columns:
    | Record<"id" | "unit_name" | "nutrient_nbr", number>
    | null = null;

  forEachCsvRecord(csv, (fields) => {
    if (!columns) {
      columns = columnIndexes(
        fields,
        ["id", "unit_name", "nutrient_nbr"],
        NUTRIENT_CSV
      );
      return;
    }

    const id = Number(fields[columns.id]);
    const column = COLUMN_INDEX_BY_NUTRIENT_ID.get(id);
    if (column === undefined) return;

    const target: NutrientTarget = {
      column,
      unit: fields[columns.unit_name],
    };
    byId.set(id, target);

    const number = Number(fields[columns.nutrient_nbr]);
    if (Number.isFinite(number)) byNumber.set(number, target);
  });

  return { byId, byNumber };
}

/** Food category id to its description. */
function parseFoodCategories(csv: Buffer): Map<number, string> {
  const categories = new Map<number, string>();
  let columns: Record<"id" | "description", number> | null = null;

  forEachCsvRecord(csv, (fields) => {
    if (!columns) {
      columns = columnIndexes(fields, ["id", "description"], FOOD_CATEGORY_CSV);
      return;
    }
    const id = Number(fields[columns.id]);
    if (!Number.isFinite(id)) return;
    categories.set(id, fields[columns.description]);
  });

  return categories;
}

// --- Dataset ingestion -----------------------------------------------------

/**
 * Reads one dataset's foods and their nutrients.
 *
 * Rows are filtered to the archive's own data type. Archives from April 2023
 * onward bundle the supporting tables, which include foods from *other* data
 * types, so without this filter the Foundation archive would contribute branded
 * rows too.
 */
function readDataset(
  source: DatasetSource,
  archive: Buffer,
  nutrientLookup: NutrientLookup
): FoodRow[] {
  const entries = readZipEntries(archive);
  const foodCsv = readZipEntry(
    archive,
    requireEntry(entries, FOOD_CSV, source.label)
  );

  const rowsByFdcId = new Map<number, FoodRow>();
  let foodColumns:
    | Record<"fdc_id" | "data_type" | "description" | "food_category_id", number>
    | null = null;

  forEachCsvRecord(foodCsv, (fields) => {
    if (!foodColumns) {
      foodColumns = columnIndexes(
        fields,
        ["fdc_id", "data_type", "description", "food_category_id"],
        FOOD_CSV
      );
      return;
    }
    if (fields[foodColumns.data_type] !== source.csvDataType) return;

    const fdcId = Number(fields[foodColumns.fdc_id]);
    const description = fields[foodColumns.description].trim();
    if (!Number.isFinite(fdcId) || description.length === 0) return;

    const rawCategory = Number(fields[foodColumns.food_category_id]);
    const nutrients = new Float32Array(NUTRIENT_COLUMN_COUNT).fill(NaN);

    rowsByFdcId.set(fdcId, {
      fdcId,
      dataType: source.dataType,
      description,
      categoryId: Number.isFinite(rawCategory) ? rawCategory : -1,
      nutrients,
    });
  });

  const nutrientCsv = readZipEntry(
    archive,
    requireEntry(entries, FOOD_NUTRIENT_CSV, source.label)
  );

  const targets =
    source.nutrientKeyColumn === "id"
      ? nutrientLookup.byId
      : nutrientLookup.byNumber;

  let nutrientColumns:
    | Record<"fdc_id" | "nutrient_id" | "amount", number>
    | null = null;

  forEachCsvRecord(nutrientCsv, (fields) => {
    if (!nutrientColumns) {
      nutrientColumns = columnIndexes(
        fields,
        ["fdc_id", "nutrient_id", "amount"],
        FOOD_NUTRIENT_CSV
      );
      return;
    }

    const target = targets.get(Number(fields[nutrientColumns.nutrient_id]));
    if (target === undefined) return;

    const row = rowsByFdcId.get(Number(fields[nutrientColumns.fdc_id]));
    if (!row) return;

    const amount = Number(fields[nutrientColumns.amount]);
    if (!Number.isFinite(amount)) return;

    row.nutrients[target.column] = normalizeToGrams(amount, target.unit);
  });

  // Rows with no measured nutrient at all are unusable downstream and would only
  // pollute search results.
  const rows = [...rowsByFdcId.values()].filter((row) =>
    row.nutrients.some((value) => !Number.isNaN(value))
  );

  console.log(
    `  parsed  ${source.label}: ${String(rows.length)} foods (${String(
      rowsByFdcId.size - rows.length
    )} dropped for having no nutrient data)`
  );

  // A dataset contributing nothing means the join failed, not that the archive is
  // empty — most likely the nutrient key column is wrong for this release. Fail
  // rather than quietly ship a database missing a whole data type.
  if (rows.length === 0) {
    throw new Error(
      `${source.label} contributed no foods. ${String(
        rowsByFdcId.size
      )} rows matched data type "${source.csvDataType}" but none had a nutrient ` +
        `joinable on "${source.nutrientKeyColumn}". Check that column against ` +
        `${NUTRIENT_CSV} for this release.`
    );
  }

  return rows;
}

// --- Index construction ----------------------------------------------------

function buildTextIndex(
  rows: FoodRow[],
  categoryNames: Map<number, string>,
  releases: Record<string, string>
): FdcTextIndex {
  const categories: string[] = [];
  const categoryPositions = new Map<string, number>();

  const names: string[] = [];
  const categoryIds: number[] = [];
  const tokens: Record<string, number[]> = {};

  rows.forEach((row, index) => {
    names.push(row.description);

    const categoryName = categoryNames.get(row.categoryId);
    if (categoryName === undefined || categoryName.length === 0) {
      categoryIds.push(-1);
    } else {
      let position = categoryPositions.get(categoryName);
      if (position === undefined) {
        position = categories.length;
        categories.push(categoryName);
        categoryPositions.set(categoryName, position);
      }
      categoryIds.push(position);
    }

    for (const token of new Set(tokenize(row.description))) {
      (tokens[token] ??= []).push(index);
    }
  });

  return {
    formatVersion: FDC_INDEX_FORMAT_VERSION,
    builtAt: new Date().toISOString(),
    releases,
    foodCount: rows.length,
    nutrientColumns: [...NUTRIENT_COLUMNS],
    names,
    categories,
    categoryIds,
    tokens,
  };
}

// --- Entry point -----------------------------------------------------------

function selectedDatasets(argv: string[]): DatasetSource[] {
  const flagIndex = argv.indexOf("--datasets");
  if (flagIndex === -1) {
    return DATASET_SOURCES.filter((source) => source.default);
  }

  const requested = (argv[flagIndex + 1] ?? "")
    .split(",")
    .map((key) => key.trim())
    .filter((key) => key.length > 0);

  if (requested.length === 0) {
    throw new Error("--datasets needs a comma-separated list of dataset keys");
  }

  return requested.map((key) => {
    const source = DATASET_SOURCES.find((candidate) => candidate.key === key);
    if (!source) {
      throw new Error(
        `Unknown dataset "${key}". Available: ${DATASET_SOURCES.map(
          (candidate) => candidate.key
        ).join(", ")}`
      );
    }
    return source;
  });
}

function formatBytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function main(): Promise<void> {
  const sources = selectedDatasets(process.argv.slice(2));
  console.log(
    `Building FDC database from: ${sources.map((source) => source.label).join(", ")}`
  );

  const archives = new Map<string, Buffer>();
  for (const source of sources) {
    archives.set(source.key, await ensureArchive(source));
  }

  // Supporting tables come from one recent archive so every dataset shares the
  // same units and category names. The SR Legacy archive predates the change
  // that bundled supporting data into every release.
  const supportingSource =
    sources.find((source) => source.key === SUPPORTING_DATA_KEY) ??
    DATASET_SOURCES.find((source) => source.key === SUPPORTING_DATA_KEY);
  if (!supportingSource) throw new Error("No supporting-data source configured");

  const supportingArchive =
    archives.get(supportingSource.key) ?? (await ensureArchive(supportingSource));
  const supportingEntries = readZipEntries(supportingArchive);

  const nutrientLookup = parseNutrientTable(
    readZipEntry(
      supportingArchive,
      requireEntry(supportingEntries, NUTRIENT_CSV, supportingSource.label)
    )
  );
  const categoryNames = parseFoodCategories(
    readZipEntry(
      supportingArchive,
      requireEntry(supportingEntries, FOOD_CATEGORY_CSV, supportingSource.label)
    )
  );

  if (nutrientLookup.byId.size !== NUTRIENT_COLUMN_COUNT) {
    console.warn(
      `  warn    ${NUTRIENT_CSV} covers ${String(
        nutrientLookup.byId.size
      )} of the ${String(NUTRIENT_COLUMN_COUNT)} stored nutrient columns`
    );
  }
  console.log(
    `  support ${String(nutrientLookup.byId.size)} nutrient columns, ${String(
      categoryNames.size
    )} categories`
  );

  const rows: FoodRow[] = [];
  const releases: Record<string, string> = {};
  for (const source of sources) {
    const archive = archives.get(source.key);
    if (!archive) throw new Error(`Missing archive for ${source.label}`);
    rows.push(...readDataset(source, archive, nutrientLookup));
    releases[source.label] = source.release;
    // Let the decompressed buffers go before the next dataset is read.
    archives.delete(source.key);
  }

  if (rows.length === 0) throw new Error("No foods were parsed");

  // Deterministic order: data type first (Foundation before Legacy before
  // Survey), then fdcId. Keeps rebuilds byte-identical for identical input.
  const dataTypeOrder = { Foundation: 0, Legacy: 1, Survey: 2 };
  rows.sort(
    (a, b) =>
      dataTypeOrder[a.dataType] - dataTypeOrder[b.dataType] ||
      a.fdcId - b.fdcId
  );

  const encodable: EncodableFood[] = rows.map((row) => ({
    fdcId: row.fdcId,
    dataType: row.dataType,
    nutrients: row.nutrients,
  }));

  const nutrientBytes = encodeNutrientBlock(encodable);
  const index = buildTextIndex(rows, categoryNames, releases);
  const indexBytes = Buffer.from(JSON.stringify(index), "utf8");

  await mkdir(OUTPUT_DIRECTORY, { recursive: true });
  await writeFile(path.join(OUTPUT_DIRECTORY, NUTRIENT_ASSET), nutrientBytes);
  await writeFile(path.join(OUTPUT_DIRECTORY, INDEX_ASSET), indexBytes);
  await writeFile(
    path.join(OUTPUT_DIRECTORY, MANIFEST),
    `${JSON.stringify(
      {
        formatVersion: FDC_INDEX_FORMAT_VERSION,
        builtAt: index.builtAt,
        releases,
        foodCount: index.foodCount,
        byDataType: Object.fromEntries(
          Object.keys(dataTypeOrder).map((dataType) => [
            dataType,
            rows.filter((row) => row.dataType === dataType).length,
          ])
        ),
        nutrientColumnCount: NUTRIENT_COLUMN_COUNT,
        categoryCount: index.categories.length,
        tokenCount: Object.keys(index.tokens).length,
        assetBytes: {
          [NUTRIENT_ASSET]: nutrientBytes.length,
          [INDEX_ASSET]: indexBytes.length,
        },
      },
      null,
      2
    )}\n`
  );

  console.log(
    `\n  ${String(index.foodCount)} foods, ${String(
      NUTRIENT_COLUMN_COUNT
    )} nutrients, ${String(Object.keys(index.tokens).length)} search tokens`
  );
  console.log(`  ${NUTRIENT_ASSET}  ${formatBytes(nutrientBytes.length)}`);
  console.log(`  ${INDEX_ASSET}      ${formatBytes(indexBytes.length)}`);
  console.log(
    `  total          ${formatBytes(nutrientBytes.length + indexBytes.length)}`
  );
}

// Not top-level `await`: the package is CommonJS, so tsx transpiles this file to
// CJS where top-level await is unavailable.
main().catch((error: unknown) => {
  console.error(`\n${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
