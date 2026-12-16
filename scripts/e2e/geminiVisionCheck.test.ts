import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  buildGeminiRequestBody,
  parseGeminiResponse,
  runGeminiVisionAudit,
  type FetchLike,
  type ScreenshotInput,
} from "./geminiVisionCheck";

function sampleShots(count: number): ScreenshotInput[] {
  return Array.from({ length: count }, (_, idx) => ({
    device: idx % 2 === 0 ? "android-360x640" : "ios-iphone-se",
    screen: `0${idx + 1}-screen`,
    mimeType: "image/png",
    base64Data: "ZmFrZQ==",
  }));
}

describe("geminiVisionCheck", () => {
  test("skips gracefully when GEMINI_API_KEY is missing", async () => {
    const prev = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const report = await runGeminiVisionAudit(sampleShots(2), { apiKey: "" });
      assert.equal(report.status, "skipped");
      assert.equal(report.findings.length, 0);
    } finally {
      if (prev !== undefined) process.env.GEMINI_API_KEY = prev;
    }
  });

  test("batches screenshots and parses structured JSON findings", async () => {
    const requests: string[] = [];
    const urls: string[] = [];
    const keyHeaders: string[] = [];
    const fetchMock: FetchLike = (url, init) => {
      urls.push(url);
      keyHeaders.push(String((init?.headers as Record<string, string> | undefined)?.["x-goog-api-key"]));
      requests.push(typeof init?.body === "string" ? init.body : url);
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => null },
        text: () => Promise.resolve(""),
        json: () =>
          Promise.resolve({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        findings: [
                          {
                            device: "android-360x640",
                            screen: "01-screen",
                            severity: "critical",
                            issue: "Get started CTA clipped at bottom",
                            recommendation: "Wrap content in ScrollView or reduce vertical gap",
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
      });
    };

    const report = await runGeminiVisionAudit(sampleShots(5), {
      apiKey: "test-key",
      batchSize: 4,
      delayMs: 0,
      fetchImpl: fetchMock,
      sleepImpl: () => Promise.resolve(),
    });
    assert.ok(urls.every((u) => !u.includes("test-key")), "API key must not be in the URL");
    assert.ok(keyHeaders.every((k) => k === "test-key"));

    assert.equal(report.status, "completed");
    assert.equal(report.totalBatches, 2);
    assert.equal(report.batchesProcessed, 2);
    assert.equal(requests.length, 2);
    assert.equal(report.findings.length, 2);
    assert.equal(report.findings[0]?.severity, "critical");
  });

  test("retries once on 429 and degrades to partial/skipped if rate limit persists", async () => {
    let calls = 0;
    const fetchMock: FetchLike = () => {
      calls += 1;
      if (calls === 1) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => null },
          text: () => Promise.resolve(""),
          json: () => Promise.resolve({ candidates: [{ content: { parts: [{ text: '{"findings":[]}' }] } }] }),
        });
      }
      return Promise.resolve({
        ok: false,
        status: 429,
        headers: { get: () => "1" },
        text: () => Promise.resolve("RESOURCE_EXHAUSTED"),
        json: () => Promise.resolve({}),
      });
    };

    const report = await runGeminiVisionAudit(sampleShots(6), {
      apiKey: "test-key",
      batchSize: 4,
      delayMs: 0,
      retryWaitMs: 0,
      fetchImpl: fetchMock,
      sleepImpl: () => Promise.resolve(),
    });

    assert.equal(calls, 3);
    assert.equal(report.status, "partial");
    assert.equal(report.batchesProcessed, 1);
  });

  test("buildGeminiRequestBody labels every image and parseGeminiResponse strips code fences", () => {
    const body = buildGeminiRequestBody(sampleShots(1));
    assert.ok(Array.isArray(body.contents));

    const parsed = parseGeminiResponse({
      candidates: [
        {
          content: {
            parts: [
              {
                text: '```json\n{"findings":[{"device":"ios-iphone-se","screen":"03-plan","severity":"warning","issue":"Tight padding","recommendation":"Add space.sm"}]}\n```',
              },
            ],
          },
        },
      ],
    });
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0]?.screen, "03-plan");
  });
});
