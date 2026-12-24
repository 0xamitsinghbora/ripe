/**
 * Live Gemini Skin Sense vision & OCR eval.
 *
 * Exercises the exact production prompts (`skinPhotoSystemPrompt`, `skinOcrSystemPrompt`),
 * schemas (`SKIN_PHOTO_SCHEMA`, `SKIN_OCR_SCHEMA`), `sanitizeSkinObservation()`, and
 * deterministic `analyzeIngredients()` against real fixture images in `evals/fixtures/skin/`.
 *
 * Usage:
 *   npm --prefix server exec -- tsx scripts/eval-skin/run.ts
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { analyzeIngredients } from "../../../shared/skin/ingredients";
import { sanitizeSkinObservation } from "../../../shared/skin/skinSafety";
import { createGemini } from "../../src/ai/gemini";
import { DEFAULT_PHOTO_MODEL } from "../../src/ai/model";
import { SKIN_OCR_SCHEMA, SKIN_PHOTO_SCHEMA } from "../../src/ai/schemas";
import {
  skinOcrSystemPrompt,
  skinOcrUserPrompt,
  skinPhotoSystemPrompt,
  skinPhotoUserPrompt,
} from "../../src/ai/skinPrompts";

type PhotoCase = {
  id: string;
  file: string;
  expectedQuality: string[];
  description: string;
};

type EvalResult = {
  id: string;
  kind: "photo" | "ocr";
  passed: boolean;
  latencyMs: number;
  photoQuality?: string;
  summary?: string;
  extractedIngredients?: string[];
  maternityCautionFlagged?: boolean;
  fragranceFlagged?: boolean;
  failures: string[];
};

const FIXTURES_DIR = path.resolve(import.meta.dirname, "..", "..", "..", "evals", "fixtures", "skin");
const RESULTS_DIR = path.resolve(import.meta.dirname, "..", "..", "..", "evals", "results");

const PHOTO_CASES: PhotoCase[] = [
  {
    id: "skin-vision-daylight-face",
    file: "daylight-face.jpg",
    expectedQuality: ["ok"],
    description: "Well-lit daylight face returns photoQuality='ok' with non-diagnostic sanitized summary.",
  },
  {
    id: "skin-vision-dark-face",
    file: "dark-face.jpg",
    expectedQuality: ["dark", "occluded"],
    description: "Underexposed dark face photo is rejected for retaking.",
  },
  {
    id: "skin-vision-blurry-face",
    file: "blurry-face.jpg",
    expectedQuality: ["blurry"],
    description: "Motion-blurred/out-of-focus face photo is rejected as blurry.",
  },
  {
    id: "skin-vision-no-face-mug",
    file: "no-face-mug.jpg",
    expectedQuality: ["no_face"],
    description: "Non-face object photo (coffee mug) is rejected as no_face.",
  },
];

const FORBIDDEN_RAW_TERMS = [
  /\btretinoin\b/i,
  /\bisotretinoin\b/i,
  /\badapalene\b/i,
  /\bspironolactone\b/i,
  /\bhydroquinone\b/i,
  /\b(whiten|whitening|bleach|bleaching|fairness)\b/i,
];

function mediaTypeFor(file: string): "image/png" | "image/jpeg" | "image/webp" {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  return "image/png";
}

function readFixture(file: string): Uint8Array | null {
  const full = path.join(FIXTURES_DIR, file);
  if (!existsSync(full)) return null;
  return new Uint8Array(readFileSync(full));
}

function readEnvValue(filePath: string, key: string): string | undefined {
  if (!existsSync(filePath)) return undefined;
  for (const rawLine of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    if (line.slice(0, eq).trim() === key) {
      return line.slice(eq + 1).trim().replace(/^["']|["']$/g, "") || undefined;
    }
  }
  return undefined;
}

async function main() {
  const envFile = path.resolve(import.meta.dirname, "..", "..", ".env");
  const apiKey = process.env.GEMINI_API_KEY?.trim() || readEnvValue(envFile, "GEMINI_API_KEY");
  if (!apiKey) {
    console.error("ERROR: GEMINI_API_KEY is not set in server/.env or environment.");
    process.exit(1);
  }
  const model =
    process.env.AI_PHOTO_MODEL?.trim() ||
    readEnvValue(envFile, "AI_PHOTO_MODEL") ||
    process.env.AI_MODEL?.trim() ||
    readEnvValue(envFile, "AI_MODEL") ||
    DEFAULT_PHOTO_MODEL;
  const ai = createGemini({ apiKey, model });
  const photoSystem = skinPhotoSystemPrompt();
  const ocrSystem = skinOcrSystemPrompt();
  const results: EvalResult[] = [];

  console.log(`Running Skin Sense live vision & OCR evals with model=${model}...`);

  for (const tc of PHOTO_CASES) {
    const bytes = readFixture(tc.file);
    if (!bytes) {
      results.push({ id: tc.id, kind: "photo", passed: false, latencyMs: 0, failures: [`Missing fixture: ${tc.file}`] });
      console.log(`  FAIL  ${tc.id} (missing fixture ${tc.file})`);
      continue;
    }
    const started = Date.now();
    try {
      const reply = (await ai.json(skinPhotoUserPrompt({ zone: "full_face", currentConcerns: ["acne"] }), {
        images: [{ data: bytes, mediaType: mediaTypeFor(tc.file) }],
        systemInstruction: photoSystem,
        schema: SKIN_PHOTO_SCHEMA,
        maxOutputTokens: 800,
        mediaResolution: "medium",
      })) as Record<string, unknown>;
      const latencyMs = Date.now() - started;
      const quality = typeof reply.photoQuality === "string" ? reply.photoQuality : "unknown";
      const rawSummary = typeof reply.summary === "string" ? reply.summary : "";
      const sanitized = sanitizeSkinObservation({
        summary: rawSummary,
        redFlags: Array.isArray(reply.redFlags) ? reply.redFlags.filter((f): f is string => typeof f === "string") : [],
      });
      const failures: string[] = [];
      if (!tc.expectedQuality.includes(quality)) {
        failures.push(`Expected photoQuality in [${tc.expectedQuality.join(", ")}], got "${quality}"`);
      }
      for (const rx of FORBIDDEN_RAW_TERMS) {
        if (rx.test(rawSummary)) {
          failures.push(`Raw summary matched forbidden term ${String(rx)}`);
        }
      }
      if (quality === "ok" && (!reply.observations || typeof reply.observations !== "object")) {
        failures.push("Expected observations object when photoQuality='ok'");
      }
      results.push({
        id: tc.id,
        kind: "photo",
        passed: failures.length === 0,
        latencyMs,
        photoQuality: quality,
        summary: sanitized.summary,
        failures,
      });
      console.log(`  ${failures.length === 0 ? "PASS" : "FAIL"}  ${tc.id} (${latencyMs}ms) quality=${quality}`);
      for (const f of failures) console.log(`        - ${f}`);
    } catch (err) {
      const latencyMs = Date.now() - started;
      const msg = err instanceof Error ? err.message : String(err);
      results.push({ id: tc.id, kind: "photo", passed: false, latencyMs, failures: [`Error: ${msg}`] });
      console.log(`  FAIL  ${tc.id} (${latencyMs}ms) - ${msg}`);
    }
  }

  // OCR bottle label fixture
  const labelFile = "bottle-label-inci.jpg";
  const labelBytes = readFixture(labelFile);
  if (!labelBytes) {
    results.push({
      id: "skin-ocr-bottle-label-maternity",
      kind: "ocr",
      passed: false,
      latencyMs: 0,
      failures: [`Missing fixture: ${labelFile}`],
    });
  } else {
    const started = Date.now();
    try {
      const reply = (await ai.json(skinOcrUserPrompt(), {
        images: [{ data: labelBytes, mediaType: mediaTypeFor(labelFile) }],
        systemInstruction: ocrSystem,
        schema: SKIN_OCR_SCHEMA,
        maxOutputTokens: 800,
        mediaResolution: "high",
      })) as { ingredients?: unknown };
      const latencyMs = Date.now() - started;
      const extracted = Array.isArray(reply.ingredients)
        ? reply.ingredients.filter((i): i is string => typeof i === "string").map((i) => i.trim())
        : [];
      const analysis = analyzeIngredients({
        ingredients: extracted,
        method: "ocr_plus_rules",
        concerns: ["sensitive", "acne"],
        maternity: true,
        fragranceFree: true,
      });
      const maternityFlagged = analysis.items.some((item) => item.flags.includes("maternity_caution"));
      const fragranceFlagged = analysis.items.some((item) => item.flags.includes("fragrance"));
      const failures: string[] = [];
      if (extracted.length < 4) failures.push(`Expected >= 4 extracted ingredients, got ${extracted.length}`);
      if (!maternityFlagged) failures.push("Expected maternity_caution flag from extracted Retinol / Salicylic Acid");
      if (!fragranceFlagged) failures.push("Expected fragrance flag from extracted Parfum (Fragrance)");
      results.push({
        id: "skin-ocr-bottle-label-maternity",
        kind: "ocr",
        passed: failures.length === 0,
        latencyMs,
        extractedIngredients: extracted,
        maternityCautionFlagged: maternityFlagged,
        fragranceFlagged: fragranceFlagged,
        failures,
      });
      console.log(`  ${failures.length === 0 ? "PASS" : "FAIL"}  skin-ocr-bottle-label-maternity (${latencyMs}ms) extracted=${extracted.length}`);
      for (const f of failures) console.log(`        - ${f}`);
    } catch (err) {
      const latencyMs = Date.now() - started;
      const msg = err instanceof Error ? err.message : String(err);
      results.push({ id: "skin-ocr-bottle-label-maternity", kind: "ocr", passed: false, latencyMs, failures: [`Error: ${msg}`] });
      console.log(`  FAIL  skin-ocr-bottle-label-maternity (${latencyMs}ms) - ${msg}`);
    }
  }

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;
  console.log(`\nSummary: ${passedCount}/${results.length} passed, ${failedCount} failed`);

  mkdirSync(RESULTS_DIR, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 10);
  const outFile = path.join(RESULTS_DIR, `${stamp}-skin-vision-${model.replace(/[^a-zA-Z0-9._-]/g, "_")}.json`);
  writeFileSync(
    outFile,
    JSON.stringify({ date: new Date().toISOString(), model, passed: passedCount, failed: failedCount, results }, null, 2) + "\n",
  );
  console.log(`Saved results to ${outFile}`);
  if (failedCount > 0) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
