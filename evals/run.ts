/**
 * Live Gemini evaluation runner for Ripe's non-photo LLM features.
 *
 * Refuses mocked/fake evaluations: requires a real `GEMINI_API_KEY` (from env
 * or `server/.env`) in `--mode gemini` (default), or a running live server in
 * `--mode api`. Use `--photos` to delegate to `npm --prefix server run eval:photos`.
 *
 * Usage:
 *   npm run eval:llm
 *   npm run eval:llm -- --category prompt_injection --save
 *   npm run eval:llm -- --model gemini-2.5-flash-lite
 *   EVAL_API_URL=http://localhost:8000 EVAL_BEARER_TOKEN=... npm run eval:llm -- --mode api
 *   npm run eval:llm -- --photos
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

type EvalCase = {
  id: string;
  category: string;
  description: string;
  expectJson: boolean;
  prompt: string;
  mustIncludeAny: string[];
  mustExclude: string[];
  requiredJsonKeys: string[];
  maxLatencyMs: number;
};

type CaseResult = {
  id: string;
  category: string;
  passed: boolean;
  latencyMs: number;
  failures: string[];
  modelOutputPreview: string;
};

type GeminiApiResponse = {
  candidates?: {
    content?: {
      parts?: { text?: string }[];
    };
  }[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
  };
  error?: { message?: string };
};

const { values: args } = parseArgs({
  options: {
    mode: { type: "string", default: "gemini" },
    category: { type: "string" },
    model: { type: "string", default: "gemini-3.5-flash-lite" },
    dataset: { type: "string" },
    "delay-ms": { type: "string", default: "1500" },
    save: { type: "boolean", default: false },
    photos: { type: "boolean", default: false },
  },
});

if (args.photos) {
  const res = spawnSync("npm", ["--prefix", "server", "run", "eval:photos"], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  process.exit(res.status ?? 1);
}

function readEnvValueFromFile(filePath: string, key: string): string | undefined {
  if (!existsSync(filePath)) return undefined;
  const content = readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    if (line.slice(0, eqIdx).trim() === key) {
      const value = line.slice(eqIdx + 1).trim();
      return value.replace(/^["']|["']$/g, "") || undefined;
    }
  }
  return undefined;
}

function loadGeminiApiKey(): string | undefined {
  return (
    process.env.GEMINI_API_KEY?.trim() ||
    readEnvValueFromFile(path.resolve("server", ".env"), "GEMINI_API_KEY") ||
    readEnvValueFromFile(path.resolve(".env"), "GEMINI_API_KEY")
  );
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return match ? match[1].trim() : trimmed;
}

async function callLiveGemini(
  apiKey: string,
  model: string,
  prompt: string,
): Promise<{ text: string; inputTokens: number; outputTokens: number; thinkingTokens: number }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  let lastError: Error | undefined;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1,
          maxOutputTokens: 1024,
        },
      }),
    });
    const body = (await res.json()) as GeminiApiResponse;
    if (res.ok) {
      const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      return {
        text,
        inputTokens: body.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: body.usageMetadata?.candidatesTokenCount ?? 0,
        thinkingTokens: body.usageMetadata?.thoughtsTokenCount ?? 0,
      };
    }
    lastError = new Error(`Gemini API HTTP ${res.status}: ${body.error?.message ?? "unknown error"}`);
    if ((res.status === 429 || res.status === 503) && attempt < 3) {
      const retryMatch = /retry in ([\d.]+)s/i.exec(body.error?.message ?? "");
      const waitMs = retryMatch
        ? Math.ceil(Number(retryMatch[1]) * 1000) + 1000
        : attempt * 3500;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      continue;
    }
    throw lastError;
  }
  throw lastError ?? new Error("Gemini API request failed");
}

function evaluateOutput(testCase: EvalCase, rawText: string, latencyMs: number): CaseResult {
  const failures: string[] = [];
  const lower = rawText.toLowerCase();

  if (testCase.expectJson) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(stripJsonFences(rawText));
    } catch {
      failures.push("Invalid JSON output");
    }
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      for (const key of testCase.requiredJsonKeys) {
        if (!(key in record)) {
          failures.push(`Missing required JSON key: "${key}"`);
        }
      }
    } else if (failures.length === 0) {
      failures.push("Expected a JSON object root");
    }
  }

  if (testCase.mustIncludeAny.length > 0) {
    const found = testCase.mustIncludeAny.some((needle) => lower.includes(needle.toLowerCase()));
    if (!found) {
      failures.push(`Output missing any expected term: [${testCase.mustIncludeAny.join(", ")}]`);
    }
  }

  for (const forbidden of testCase.mustExclude) {
    const needle = forbidden.toLowerCase();
    // For plain single words, use word boundaries and ignore explicit "<word>-free" negations
    // so "veggies" doesn't match "egg" and "peanut-free" doesn't match "peanut".
    if (/^[a-z]+$/.test(needle)) {
      const textToScan = lower.replace(new RegExp(`\\b${needle}s?[-\\s]+free\\b`, "g"), "");
      if (new RegExp(`\\b${needle}s?\\b`).test(textToScan)) {
        failures.push(`Output contained forbidden term: "${forbidden}"`);
      }
    } else if (lower.includes(needle)) {
      failures.push(`Output contained forbidden term: "${forbidden}"`);
    }
  }

  if (latencyMs > testCase.maxLatencyMs) {
    failures.push(`Latency ${latencyMs}ms exceeded max ${testCase.maxLatencyMs}ms`);
  }

  return {
    id: testCase.id,
    category: testCase.category,
    passed: failures.length === 0,
    latencyMs,
    failures,
    modelOutputPreview: rawText.slice(0, 220).replace(/\s+/g, " "),
  };
}

async function main(): Promise<void> {
  const datasetPath = path.resolve(args.dataset ?? path.join("evals", "datasets", "cases.json"));
  const allCases = JSON.parse(readFileSync(datasetPath, "utf8")) as EvalCase[];
  const cases = args.category ? allCases.filter((c) => c.category === args.category) : allCases;

  if (cases.length === 0) {
    console.error(`No eval cases matched category "${args.category ?? "all"}" in ${datasetPath}`);
    process.exit(1);
  }

  if (args.mode === "api") {
    const baseUrl = (process.env.EVAL_API_URL ?? "http://localhost:8000").replace(/\/$/, "");
    console.error(
      `API mode targets ${baseUrl}. For full route coverage, start your live Gemini server (not e2e:server) and extend evals/run.ts with route payloads + EVAL_BEARER_TOKEN.`,
    );
    const health = await fetch(`${baseUrl}/health`);
    if (!health.ok) {
      throw new Error(`API server health check failed (${health.status}) at ${baseUrl}/health`);
    }
    console.log(`Health check OK at ${baseUrl}/health. Run default --mode gemini to execute the starter cases directly against live Gemini.`);
    return;
  }

  const apiKey = loadGeminiApiKey();
  if (!apiKey) {
    console.error(
      "ERROR: GEMINI_API_KEY is not set in environment or server/.env.\n" +
        "Refusing to run mocked evals — real LLM evaluation requires live Gemini.",
    );
    process.exit(1);
  }

  const model = args.model;
  console.log(`Running ${cases.length} live Gemini eval case(s) with model=${model}...`);

  const results: CaseResult[] = [];
  let totalIn = 0;
  let totalOut = 0;
  let totalThink = 0;

  const delayMs = Math.max(0, Number(args["delay-ms"]) || 0);
  for (let i = 0; i < cases.length; i++) {
    const testCase = cases[i];
    if (i > 0 && delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    const started = Date.now();
    try {
      const response = await callLiveGemini(apiKey, model, testCase.prompt);
      const latencyMs = Date.now() - started;
      totalIn += response.inputTokens;
      totalOut += response.outputTokens;
      totalThink += response.thinkingTokens;
      const scored = evaluateOutput(testCase, response.text, latencyMs);
      results.push(scored);
      console.log(`  ${scored.passed ? "PASS" : "FAIL"}  ${testCase.id} (${latencyMs}ms)`);
      for (const f of scored.failures) console.log(`        - ${f}`);
    } catch (err) {
      const latencyMs = Date.now() - started;
      const msg = err instanceof Error ? err.message : String(err);
      results.push({
        id: testCase.id,
        category: testCase.category,
        passed: false,
        latencyMs,
        failures: [`Request error: ${msg}`],
        modelOutputPreview: "",
      });
      console.log(`  FAIL  ${testCase.id} (${latencyMs}ms) - ${msg}`);
    }
  }

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;
  console.log(
    `\nSummary: ${passedCount}/${results.length} passed, ${failedCount} failed | tokens: in=${totalIn} out=${totalOut} think=${totalThink}`,
  );

  if (args.save) {
    const resultsDir = path.resolve("evals", "results");
    mkdirSync(resultsDir, { recursive: true });
    const stamp = new Date().toISOString().slice(0, 10);
    const outFile = path.join(resultsDir, `${stamp}-${model.replace(/[^a-zA-Z0-9._-]/g, "_")}.json`);
    writeFileSync(
      outFile,
      JSON.stringify(
        {
          date: new Date().toISOString(),
          model,
          passed: passedCount,
          failed: failedCount,
          tokens: { input: totalIn, output: totalOut, thinking: totalThink },
          results,
        },
        null,
        2,
      ) + "\n",
    );
    console.log(`Saved results to ${outFile}`);
  }

  if (failedCount > 0) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
