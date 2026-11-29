/**
 * Lists the members of a dataset archive with their uncompressed sizes.
 *
 *   npx tsx scripts/food-db/listEntries.ts survey
 *
 * Useful when bumping a pinned release: it shows whether the expected CSVs are
 * present and how much they weigh before anything is decompressed.
 */

import { ensureArchive } from "./archive";
import { DATASET_SOURCES } from "./sources";
import { readZipEntries } from "./zip";

async function main(): Promise<void> {
  const key = process.argv[2];
  const source = DATASET_SOURCES.find((candidate) => candidate.key === key);
  if (!source) {
    throw new Error(
      `Usage: npx tsx scripts/food-db/listEntries.ts <${DATASET_SOURCES.map(
        (candidate) => candidate.key
      ).join("|")}>`
    );
  }

  const archive = await ensureArchive(source);
  const entries = readZipEntries(archive)
    .slice()
    .sort((a, b) => b.uncompressedSize - a.uncompressedSize);

  for (const entry of entries) {
    console.log(
      `  ${(entry.uncompressedSize / 1048576).toFixed(1).padStart(8)} MB  ${entry.name}`
    );
  }
}

main().catch((error: unknown) => {
  console.error(`\n${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
