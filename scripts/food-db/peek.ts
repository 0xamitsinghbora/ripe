/**
 * Prints the header and first rows of a CSV inside a dataset archive.
 *
 *   npx tsx scripts/food-db/peek.ts survey food_nutrient.csv
 *
 * A debugging aid for release bumps: FDC occasionally changes column names or
 * how a dataset encodes its joins, and this shows that in one command.
 */

import { ensureArchive } from "./archive";
import { forEachCsvRecord } from "./csv";
import { DATASET_SOURCES } from "./sources";
import { findZipEntry, readZipEntries, readZipEntry } from "./zip";

async function main(): Promise<void> {
  const [key, fileName, rawLimit] = process.argv.slice(2);
  const source = DATASET_SOURCES.find((candidate) => candidate.key === key);
  if (!source || !fileName) {
    throw new Error(
      "Usage: npx tsx scripts/food-db/peek.ts <dataset> <file.csv> [rows]"
    );
  }

  const limit = Number((rawLimit as string | undefined) ?? 5);
  const archive = await ensureArchive(source);
  const entry = findZipEntry(readZipEntries(archive), fileName);
  if (!entry) throw new Error(`${source.label} archive has no ${fileName}`);

  const csv = readZipEntry(archive, entry);
  let printed = 0;
  forEachCsvRecord(csv, (fields, count) => {
    if (printed > limit) return;
    console.log(`  ${fields.slice(0, count).join(" | ")}`);
    printed += 1;
  });
}

main().catch((error: unknown) => {
  console.error(`\n${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
