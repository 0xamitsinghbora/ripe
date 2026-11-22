/**
 * Download and caching of the FDC archives.
 *
 * Archives land in `fdc-data/` (already gitignored) and are reused on subsequent
 * runs. The SR Legacy release is final and Foundation changes twice a year, so
 * re-downloading tens of megabytes on every build would be pure waste.
 */

import { createWriteStream } from "node:fs";
import { mkdir, readFile, rename, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import type { DatasetSource } from "./sources";

export const CACHE_DIRECTORY = "fdc-data";

function archivePath(cacheDirectory: string, source: DatasetSource): string {
  return path.join(cacheDirectory, path.basename(new URL(source.url).pathname));
}

async function exists(target: string): Promise<boolean> {
  try {
    const info = await stat(target);
    return info.isFile() && info.size > 0;
  } catch {
    return false;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Downloads the archive if it is not already cached, then returns its bytes.
 *
 * Streams to a temporary file and renames on success, so an interrupted download
 * never leaves a truncated archive that the next run would happily try to read.
 */
export async function ensureArchive(
  source: DatasetSource,
  cacheDirectory = CACHE_DIRECTORY
): Promise<Buffer> {
  await mkdir(cacheDirectory, { recursive: true });
  const target = archivePath(cacheDirectory, source);

  if (await exists(target)) {
    const info = await stat(target);
    console.log(
      `  cached  ${source.label}: ${path.basename(target)} (${formatBytes(info.size)})`
    );
    return readFile(target);
  }

  console.log(`  fetch   ${source.label}: ${source.url}`);
  const response = await fetch(source.url);
  if (!response.ok || !response.body) {
    throw new Error(
      `Downloading ${source.label} failed (HTTP ${String(response.status)}). ` +
        `Check the pinned URL in scripts/food-db/sources.ts against https://fdc.nal.usda.gov/download-datasets`
    );
  }

  const temporary = `${target}.partial`;
  try {
    await pipeline(
      Readable.fromWeb(
        response.body as unknown as Parameters<typeof Readable.fromWeb>[0]
      ),
      createWriteStream(temporary)
    );
    await rename(temporary, target);
  } catch (error) {
    await unlink(temporary).catch(() => undefined);
    throw error;
  }

  const info = await stat(target);
  console.log(`          saved ${formatBytes(info.size)}`);
  return readFile(target);
}
