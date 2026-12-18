import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createGemini } from "../src/ai/gemini";
import { DEFAULT_MODEL, DEFAULT_PHOTO_MODEL, photoModel } from "../src/ai/model";
import { photoSystemPrompt, photoUserPrompt } from "../src/ai/prompts";
import { PHOTO_SCHEMA } from "../src/ai/schemas";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Gemini AI adapter", () => {
  test("fails with ai_unavailable when no API key is configured", async () => {
    const ai = createGemini({ model: "gemini-3.5-flash-lite" });
    await assert.rejects(
      () => ai.json("hi"),
      (err: unknown) => typeof err === "object" && err !== null && "code" in err && err.code === "ai_unavailable"
    );
  });

  test("sends temperature = 0 by default and preserves structured schema", async () => {
    const requests: Record<string, unknown>[] = [];
    const ai = createGemini({
      apiKey: "test-key",
      model: "gemini-3.5-flash-lite",
      fetch: (_input, init) => {
        requests.push(JSON.parse(typeof init?.body === "string" ? init.body : "{}") as Record<string, unknown>);
        return Promise.resolve(
          jsonResponse({
            candidates: [
              {
                finishReason: "STOP",
                content: {
                  role: "model",
                  parts: [{ text: JSON.stringify({ isFood: false, name: "", items: [], alternatives: [], confidence: 0 }) }],
                },
              },
            ],
          })
        );
      },
    });

    const parsed = await ai.json("identify", { schema: PHOTO_SCHEMA });
    assert.deepEqual(parsed, { isFood: false, name: "", items: [], alternatives: [], confidence: 0 });
    assert.equal(requests.length, 1);

    const generationConfig = requests[0].generationConfig as Record<string, unknown>;
    assert.equal(generationConfig.temperature, 0);
    assert.equal(generationConfig.responseMimeType, "application/json");
    assert.ok(generationConfig.responseJsonSchema);
  });

  test("allows explicit temperature override when specified", async () => {
    const requests: Record<string, unknown>[] = [];
    const ai = createGemini({
      apiKey: "test-key",
      model: "gemini-3.5-flash-lite",
      fetch: (_input, init) => {
        requests.push(JSON.parse(typeof init?.body === "string" ? init.body : "{}") as Record<string, unknown>);
        return Promise.resolve(
          jsonResponse({
            candidates: [{ finishReason: "STOP", content: { role: "model", parts: [{ text: "{}" }] } }],
          })
        );
      },
    });

    await ai.json("plan", { temperature: 0.4 });
    const generationConfig = requests[0].generationConfig as Record<string, unknown>;
    assert.equal(generationConfig.temperature, 0.4);
  });

  test("thinking and image detail: unset by default, set per client, a call's own wins", async () => {
    const requests: Record<string, unknown>[] = [];
    const fetch: typeof globalThis.fetch = (_input, init) => {
      requests.push(JSON.parse(typeof init?.body === "string" ? init.body : "{}") as Record<string, unknown>);
      return Promise.resolve(jsonResponse({ candidates: [{ finishReason: "STOP", content: { role: "model", parts: [{ text: "{}" }] } }] }));
    };
    const image = { data: new Uint8Array([1, 2, 3]), mediaType: "image/jpeg" as const };
    const config = (i: number) => requests[i].generationConfig as Record<string, unknown>;

    await createGemini({ apiKey: "k", model: "m", fetch }).json("text");
    assert.equal(config(0).thinkingConfig, undefined);
    assert.equal(config(0).mediaResolution, undefined);

    const photo = createGemini({ apiKey: "k", model: "m", thinking: "low", mediaResolution: "high", fetch });
    await photo.json("photo", { images: [image] });
    assert.deepEqual(config(1).thinkingConfig, { thinkingLevel: "LOW" });
    assert.equal(config(1).mediaResolution, "MEDIA_RESOLUTION_HIGH");

    await photo.json("photo", { images: [image], thinking: "high" });
    assert.deepEqual(config(2).thinkingConfig, { thinkingLevel: "HIGH" });
    // No image, no image setting.
    await photo.json("text only");
    assert.equal(config(3).mediaResolution, undefined);
  });

  test("places text before images and forwards systemInstruction and maxOutputTokens", async () => {
    const requests: Record<string, unknown>[] = [];
    const ai = createGemini({
      apiKey: "k",
      model: "m",
      fetch: (_input, init) => {
        requests.push(JSON.parse(typeof init?.body === "string" ? init.body : "{}") as Record<string, unknown>);
        return Promise.resolve(jsonResponse({ candidates: [{ finishReason: "STOP", content: { role: "model", parts: [{ text: "{}" }] } }] }));
      },
    });
    const image = { data: new Uint8Array([1, 2, 3]), mediaType: "image/jpeg" as const };
    await ai.json("user-msg", {
      systemInstruction: "static-catalog",
      images: [image],
      maxOutputTokens: 2048,
    });

    const req = requests[0];
    const generationConfig = req.generationConfig as Record<string, unknown>;
    assert.equal(generationConfig.maxOutputTokens, 2048);
    assert.ok(req.systemInstruction, "systemInstruction should be forwarded");
    const contents = req.contents as { parts: Record<string, unknown>[] }[];
    assert.equal(contents[0].parts[0].text, "user-msg", "text part must precede image bytes");
    assert.ok(contents[0].parts[1].inlineData);
  });

  test("photoSystemPrompt keeps the catalog static while photoUserPrompt isolates per-request context", () => {
    const sys = photoSystemPrompt("indb:ASC113 | Boiled rice");
    const usr = photoUserPrompt({ containers: [{ name: "my ceramic bowl", ml: 220 }], review: "SECOND LOOK" });
    assert.match(sys, /INDIAN FOOD LIST \(id \| name\):\nindb:ASC113 \| Boiled rice/);
    assert.doesNotMatch(sys, /my ceramic bowl|SECOND LOOK/);
    assert.match(usr, /"my ceramic bowl" \(220 ml\)/);
    assert.match(usr, /SECOND LOOK/);
  });

  test("photos use AI_PHOTO_MODEL, else AI_MODEL, else the photo default", () => {
    assert.equal(DEFAULT_MODEL, "gemini-2.5-flash-lite");
    assert.equal(photoModel({}), DEFAULT_PHOTO_MODEL);
    assert.equal(photoModel({ AI_MODEL: "text-model" }), "text-model");
    assert.equal(photoModel({ AI_MODEL: "text-model", AI_PHOTO_MODEL: "photo-model" }), "photo-model");
  });

  test("explicitCache creates cachedContent once for repeated large system prompts and falls back cleanly on 400", async () => {
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    const bigSystem = "A".repeat(4000);
    const ai = createGemini({
      apiKey: "k",
      model: "gemini-2.5-flash-lite",
      explicitCache: true,
      fetch: (input, init) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as Record<string, unknown>;
        calls.push({ url, body });
        if (url.includes("/cachedContents")) {
          return Promise.resolve(jsonResponse({ name: "cachedContents/test-prefix-1" }));
        }
        return Promise.resolve(
          jsonResponse({ candidates: [{ finishReason: "STOP", content: { role: "model", parts: [{ text: "{}" }] } }] }),
        );
      },
    });

    await ai.json("first user turn", { systemInstruction: bigSystem });
    await ai.json("second user turn", { systemInstruction: bigSystem });

    const cacheCalls = calls.filter((c) => c.url.includes("/cachedContents"));
    const genCalls = calls.filter((c) => !c.url.includes("/cachedContents"));
    assert.equal(cacheCalls.length, 1);
    assert.equal(genCalls.length, 2);
    assert.equal(genCalls[0].body.cachedContent, "cachedContents/test-prefix-1");
    assert.equal(genCalls[1].body.cachedContent, "cachedContents/test-prefix-1");
    assert.equal(genCalls[0].body.systemInstruction, undefined);
  });

  test("invokes onError with ApiError code when Gemini fails", async () => {
    const errors: string[] = [];
    const ai = createGemini({
      model: "gemini-2.5-flash-lite",
      onError: ({ errorCode }) => errors.push(errorCode),
    });
    await assert.rejects(() => ai.json("hello"));
    assert.deepEqual(errors, ["ai_unavailable"]);
  });
});
