/**
 * Gemini Flash Free Tier Vision QA checker.
 *
 * Inspects Copy-B screenshots directly (no Copy-A baseline required) in
 * rate-limit-friendly batches, flagging clipped text, overlapping elements,
 * off-screen buttons, unreadable contrast, and RedBox/error screens.
 */

export type ScreenshotInput = {
  device: string;
  screen: string;
  mimeType: "image/png" | "image/jpeg";
  base64Data: string;
};

export type AiVisualFinding = {
  device: string;
  screen: string;
  severity: "critical" | "warning";
  issue: string;
  recommendation: string;
};

export type GeminiVisionReport = {
  status: "completed" | "partial" | "skipped";
  model: string;
  batchesProcessed: number;
  totalBatches: number;
  skippedReason?: string;
  findings: AiVisualFinding[];
};

export type FetchLike = (input: string, init?: RequestInit) => Promise<{
  ok: boolean;
  status: number;
  headers: { get: (name: string) => string | null };
  json: () => Promise<unknown>;
  text: () => Promise<string>;
}>;

export type GeminiVisionOptions = {
  apiKey?: string;
  model?: string;
  batchSize?: number;
  delayMs?: number;
  retryWaitMs?: number;
  fetchImpl?: FetchLike;
  sleepImpl?: (ms: number) => Promise<void>;
};

const DEFAULT_MODEL = "gemini-2.5-flash";
const DEFAULT_BATCH_SIZE = 4;
const DEFAULT_DELAY_MS = 4500;
const DEFAULT_RETRY_WAIT_MS = 15000;

const SYSTEM_PROMPT = `You are a mobile QA engineer auditing screenshots of the Ripe fitness & nutrition app across different Android and iOS phone dimensions.
Inspect each screenshot independently (there is no baseline) and report ONLY real user-visible UI defects:
- Clipped or cut-off buttons, cards, or text (partially off-screen or covered by system status/nav/home bars)
- Overlapping text, icons, or controls
- Truncated critical labels where text is unreadable or cut off mid-word
- Unreadable color contrast or React Native RedBox / error screens
- Broken responsive spacing (e.g. squished columns or unusable tiny targets)

Ignore intentional scroll content cleanly ending at the bottom edge of a ScrollView.
Return ONLY valid JSON matching:
{
  "findings": [
    {
      "device": "<exact device label provided>",
      "screen": "<exact screen label provided>",
      "severity": "critical" | "warning",
      "issue": "<concise description of the defect>",
      "recommendation": "<brief layout fix>"
    }
  ]
}
If all screenshots in the batch look clean, return {"findings": []}.`;

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function chunkScreenshots<T>(items: T[], size: number): T[][] {
  const safeSize = Math.max(1, size);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

export function buildGeminiRequestBody(batch: ScreenshotInput[]): Record<string, unknown> {
  const parts: Record<string, unknown>[] = [
    {
      text: `Audit these ${batch.length} mobile app screenshots. Each image is preceded by its device and screen label.`,
    },
  ];

  for (const shot of batch) {
    parts.push({
      text: `Screenshot label -> device="${shot.device}", screen="${shot.screen}"`,
    });
    parts.push({
      inline_data: {
        mime_type: shot.mimeType,
        data: shot.base64Data,
      },
    });
  }

  return {
    system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
  };
}

export function parseGeminiResponse(payload: unknown): AiVisualFinding[] {
  if (typeof payload !== "object" || payload === null) return [];
  const root = payload as Record<string, unknown>;
  const candidates = Array.isArray(root.candidates) ? root.candidates : [];
  const first = candidates[0] as Record<string, unknown> | undefined;
  const content = first?.content as Record<string, unknown> | undefined;
  const parts = Array.isArray(content?.parts) ? content.parts : [];
  const textPart = parts.find(
    (p): p is { text: string } => typeof p === "object" && p !== null && typeof (p as Record<string, unknown>).text === "string",
  );
  if (!textPart) return [];

  const cleaned = textPart.text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/, "")
    .trim();
  const parsed: unknown = JSON.parse(cleaned);
  if (typeof parsed !== "object" || parsed === null) return [];
  const rawFindings = (parsed as Record<string, unknown>).findings;
  if (!Array.isArray(rawFindings)) return [];

  const findings: AiVisualFinding[] = [];
  for (const item of rawFindings) {
    if (typeof item !== "object" || item === null) continue;
    const f = item as Record<string, unknown>;
    const device = typeof f.device === "string" ? f.device : "unknown";
    const screen = typeof f.screen === "string" ? f.screen : "unknown";
    const severity = f.severity === "critical" ? "critical" : "warning";
    const issue = typeof f.issue === "string" ? f.issue.trim() : "";
    const recommendation = typeof f.recommendation === "string" ? f.recommendation.trim() : "";
    if (!issue) continue;
    findings.push({ device, screen, severity, issue, recommendation });
  }
  return findings;
}

/** Run Gemini Flash visual QA over collected Copy-B screenshots. */
export async function runGeminiVisionAudit(
  screenshots: ScreenshotInput[],
  options: GeminiVisionOptions = {},
): Promise<GeminiVisionReport> {
  const model = options.model ?? process.env.GEMINI_VISION_MODEL ?? DEFAULT_MODEL;
  const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY ?? "";

  if (!apiKey.trim()) {
    return {
      status: "skipped",
      model,
      batchesProcessed: 0,
      totalBatches: 0,
      skippedReason: "GEMINI_API_KEY is not set; skipped AI visual audit.",
      findings: [],
    };
  }

  if (screenshots.length === 0) {
    return {
      status: "skipped",
      model,
      batchesProcessed: 0,
      totalBatches: 0,
      skippedReason: "No screenshots found to audit.",
      findings: [],
    };
  }

  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  const delayMs = options.delayMs ?? DEFAULT_DELAY_MS;
  const retryWaitMs = options.retryWaitMs ?? DEFAULT_RETRY_WAIT_MS;
  const fetchFn: FetchLike = options.fetchImpl ?? ((url, init) => fetch(url, init));
  const sleepFn = options.sleepImpl ?? defaultSleep;

  const batches = chunkScreenshots(screenshots, batchSize);
  // The key goes in a header, not the query string, so it never shows up in logged URLs.
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const allFindings: AiVisualFinding[] = [];
  let batchesProcessed = 0;

  for (let i = 0; i < batches.length; i += 1) {
    const batch = batches[i];
    if (i > 0 && delayMs > 0) {
      await sleepFn(delayMs);
    }

    const body = JSON.stringify(buildGeminiRequestBody(batch));
    const send = () =>
      fetchFn(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body,
      });

    let res = await send();
    if (res.status === 429) {
      const retryAfterSec = Number(res.headers.get("retry-after") ?? "");
      const waitMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0 ? retryAfterSec * 1000 : retryWaitMs;
      await sleepFn(waitMs);
      res = await send();
    }

    if (res.status === 429) {
      return {
        status: batchesProcessed > 0 ? "partial" : "skipped",
        model,
        batchesProcessed,
        totalBatches: batches.length,
        skippedReason: "Gemini free tier rate limit (429) exhausted; returning partial results.",
        findings: allFindings,
      };
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        status: batchesProcessed > 0 ? "partial" : "skipped",
        model,
        batchesProcessed,
        totalBatches: batches.length,
        skippedReason: `Gemini API returned HTTP ${res.status}${errText ? `: ${errText.slice(0, 160)}` : ""}`,
        findings: allFindings,
      };
    }

    const json = await res.json();
    allFindings.push(...parseGeminiResponse(json));
    batchesProcessed += 1;
  }

  return {
    status: "completed",
    model,
    batchesProcessed,
    totalBatches: batches.length,
    findings: allFindings,
  };
}
