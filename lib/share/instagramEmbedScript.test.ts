import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseWebViewExtractMessage } from "./instagramEmbedScript";
import {
  clearInstagramWatchHandoff,
  consumeInstagramWatchResult,
  stashInstagramWatchResult,
} from "./instagramWatchHandoff";

describe("parseWebViewExtractMessage", () => {
  it("accepts DOM video URLs on Meta CDN and rejects non-Meta hosts", () => {
    const valid = parseWebViewExtractMessage(
      JSON.stringify({
        type: "dom",
        href: "https://www.instagram.com/reel/ABC/embed/captioned/",
        videoUrl: "https://scontent.cdninstagram.com/v/t50/clip.mp4",
        imageUrls: ["https://evil.com/x.jpg", "https://scontent.cdninstagram.com/v/t51.2885-15/cover.jpg"],
        caption: "High protein oats recipe with chia and whey",
        html: "",
      }),
    );
    assert.equal(valid.kind, "video");
    assert.equal(valid.videoUrl, "https://scontent.cdninstagram.com/v/t50/clip.mp4");
    assert.deepEqual(valid.imageUrls, ["https://scontent.cdninstagram.com/v/t51.2885-15/cover.jpg"]);
  });

  it("aborts immediately on login_wall message or login redirect href", () => {
    assert.equal(parseWebViewExtractMessage(JSON.stringify({ type: "login_wall" })).kind, "login_wall");
    assert.equal(
      parseWebViewExtractMessage(
        JSON.stringify({
          type: "dom",
          href: "https://www.instagram.com/accounts/login/?next=/reel/ABC/",
          html: "",
        }),
      ).kind,
      "login_wall",
    );
  });

  it("returns empty on malformed JSON", () => {
    assert.equal(parseWebViewExtractMessage("{not-json").kind, "empty");
  });
});

describe("instagramWatchHandoff", () => {
  it("consumes stashed workout result exactly once when kind and URL match", () => {
    clearInstagramWatchHandoff();
    stashInstagramWatchResult({
      status: "ok",
      kind: "workout",
      platform: "instagram",
      canonicalUrl: "https://www.instagram.com/reel/XYZ/",
      canonicalId: "XYZ",
      sourceBasis: "instagram_video",
      cacheHit: false,
      generatedByModel: true,
      workout: { title: "Upper Body", exercises: [{ rawName: "Push-Up", sets: 3, reps: "12" }], claims: [] },
    });
    assert.equal(consumeInstagramWatchResult("recipe", "https://www.instagram.com/reel/XYZ/"), null);
    const hit = consumeInstagramWatchResult("workout", "https://www.instagram.com/reel/XYZ/");
    assert.ok(hit?.kind === "workout");
    assert.equal(consumeInstagramWatchResult("workout", "https://www.instagram.com/reel/XYZ/"), null);
  });
});
