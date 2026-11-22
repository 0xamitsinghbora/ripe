/**
 * Pre-computes CLIP text embeddings for the food catalog and saves them as a
 * bundled asset, eliminating the need for the CLIP text encoder at runtime.
 *
 *   npm run vision:build
 *
 * Spawns a Python subprocess that loads openai/clip-vit-base-patch32 from
 * HuggingFace and encodes all prompt-template x label combinations. The script
 * then averages and normalizes per-entry vectors and writes the final matrix.
 *
 * Requires: Python 3 with `transformers` and `torch` installed.
 */

import { execFile } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { FOOD_CATALOG } from "../../lib/vision/foodCatalog";

const PROMPT_TEMPLATES = [
  (label: string) => `a photo of ${label}`,
  (label: string) => `a photo of ${label} on a plate`,
  (label: string) => `a close-up photo of ${label}`,
  (label: string) => `food photography of ${label}`,
];

const DIM = 512;
const OUTPUT_DIRECTORY = path.join("assets", "vision");
const OUTPUT_FILE = "catalog-embeddings.f32";
const PYTHON = (process.env.PYTHON as string | undefined) ?? "python";
const SCRIPT = path.join(__dirname, "clip_encode.py");

function normalize(vector: Float32Array): Float32Array {
  let sumSquares = 0;
  for (const value of vector) sumSquares += value * value;
  const magnitude = Math.sqrt(sumSquares);
  if (magnitude === 0) return vector;
  for (let i = 0; i < vector.length; i += 1) vector[i] /= magnitude;
  return vector;
}

/** Generates all prompts for every catalog entry, preserving order. */
function buildPromptList(): { prompts: string[]; promptsPerEntry: number[] } {
  const prompts: string[] = [];
  const promptsPerEntry: number[] = [];

  for (const entry of FOOD_CATALOG) {
    const phrases = [entry.label, ...(entry.aliases ?? [])];
    let count = 0;
    for (const phrase of phrases) {
      for (const template of PROMPT_TEMPLATES) {
        prompts.push(template(phrase));
        count += 1;
      }
    }
    promptsPerEntry.push(count);
  }

  return { prompts, promptsPerEntry };
}

function runPython(prompts: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      PYTHON,
      [SCRIPT],
      { maxBuffer: 256 * 1024 * 1024, encoding: "buffer" as BufferEncoding },
      (error, stdout) => {
        if (error) {
          reject(new Error(`Python failed: ${error.message}`));
          return;
        }
        resolve(stdout as unknown as Buffer);
      }
    );

    child.stderr?.on("data", (chunk: Buffer) => {
      process.stderr.write(chunk);
    });

    child.stdin?.end(JSON.stringify(prompts));
  });
}

/**
 * Averages raw per-prompt embeddings into one normalized vector per catalog
 * entry, matching the runtime ensembling logic exactly.
 */
function averageEmbeddings(
  raw: Float32Array,
  promptsPerEntry: number[]
): Float32Array {
  const matrix = new Float32Array(FOOD_CATALOG.length * DIM);
  let offset = 0;

  for (const [index, count] of promptsPerEntry.entries()) {
    const mean = new Float32Array(DIM);
    for (let p = 0; p < count; p += 1) {
      for (let d = 0; d < DIM; d += 1) {
        mean[d] += raw[offset + d];
      }
      offset += DIM;
    }
    normalize(mean);
    matrix.set(mean, index * DIM);
  }

  return matrix;
}

async function main(): Promise<void> {
  console.log(
    `Building CLIP embeddings for ${String(FOOD_CATALOG.length)} catalog entries`
  );

  const { prompts, promptsPerEntry } = buildPromptList();
  console.log(`  ${String(prompts.length)} total prompts (${String(PROMPT_TEMPLATES.length)} templates x labels+aliases)`);

  const rawBytes = await runPython(prompts);
  const expectedBytes = prompts.length * DIM * 4;
  if (rawBytes.length !== expectedBytes) {
    throw new Error(
      `Expected ${String(expectedBytes)} bytes from Python (${String(prompts.length)} x ${String(DIM)} x 4), got ${String(rawBytes.length)}`
    );
  }

  const raw = new Float32Array(
    rawBytes.buffer,
    rawBytes.byteOffset,
    rawBytes.length / 4
  );

  const matrix = averageEmbeddings(raw, promptsPerEntry);

  const expectedFloats = FOOD_CATALOG.length * DIM;
  if (matrix.length !== expectedFloats) {
    throw new Error(
      `Matrix has ${String(matrix.length)} floats, expected ${String(expectedFloats)}`
    );
  }

  await mkdir(OUTPUT_DIRECTORY, { recursive: true });
  await writeFile(
    path.join(OUTPUT_DIRECTORY, OUTPUT_FILE),
    new Uint8Array(matrix.buffer)
  );

  const sizeKB = (matrix.length * 4) / 1024;
  console.log(
    `\n  ${String(FOOD_CATALOG.length)} entries x ${String(DIM)} dims = ${sizeKB.toFixed(1)} KB`
  );
  console.log(`  Wrote ${path.join(OUTPUT_DIRECTORY, OUTPUT_FILE)}`);
}

main().catch((error: unknown) => {
  console.error(`\n${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
