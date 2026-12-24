import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canonicalizeShareUrl, inferShareIntentHint, parseSharePayload } from "./shareUrl";

describe("canonicalizeShareUrl", () => {
  it("normalizes YouTube Shorts, watch, and youtu.be URLs to stable IDs", () => {
    const short = canonicalizeShareUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ?si=abc123&feature=share");
    assert.deepEqual(short, {
      platform: "youtube_shorts",
      canonicalUrl: "https://www.youtube.com/shorts/dQw4w9WgXcQ",
      canonicalId: "dQw4w9WgXcQ",
    });

    const shortLink = canonicalizeShareUrl("https://youtu.be/dQw4w9WgXcQ?si=xyz");
    assert.equal(shortLink?.platform, "youtube");
    assert.equal(shortLink.canonicalId, "dQw4w9WgXcQ");
  });

  it("normalizes Instagram Reels and strips igsh tracking params", () => {
    const reel = canonicalizeShareUrl("https://www.instagram.com/reels/CxAbC123_/?igsh=abc==");
    assert.deepEqual(reel, {
      platform: "instagram",
      canonicalUrl: "https://www.instagram.com/reel/CxAbC123_/",
      canonicalId: "CxAbC123_",
    });
  });

  it("strips utm parameters from blog URLs", () => {
    const blog = canonicalizeShareUrl("https://example.com/rajma-recipe?utm_source=ig&page=1#comments");
    assert.equal(blog?.platform, "web");
    assert.equal(blog.canonicalUrl, "https://example.com/rajma-recipe?page=1");
  });

  it("rejects non-http protocols", () => {
    assert.equal(canonicalizeShareUrl("javascript:alert(1)"), null);
    assert.equal(canonicalizeShareUrl("file:///etc/passwd"), null);
  });
});

describe("parseSharePayload", () => {
  it("extracts bundled caption text alongside a shared URL", () => {
    const parsed = parseSharePayload({
      text: "High protein paneer bowl recipe 200g paneer https://www.instagram.com/reel/Abc123/?igsh=1",
    });
    assert.equal(parsed.platform, "instagram");
    assert.equal(parsed.canonicalId, "Abc123");
    assert.match(parsed.bundledText ?? "", /paneer bowl/i);
    assert.equal(parsed.hint, "recipe");
  });

  it("infers recipe and workout hints", () => {
    assert.equal(inferShareIntentHint("Push day workout: bench press 3x10"), "workout");
    assert.equal(inferShareIntentHint("High protein paneer curry recipe with 200g paneer"), "recipe");
    assert.equal(inferShareIntentHint("Random sunset photo"), undefined);
  });
});
