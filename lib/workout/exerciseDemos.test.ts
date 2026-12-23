import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import { EXERCISE_LIBRARY } from "@/shared/planning/exerciseLibrary";
import {
  buildYoutubeEmbedUrl,
  getExerciseDemo,
  isAllowedYoutubeEmbedUrl,
  YOUTUBE_ID_RE,
  YOUTUBE_VIDEO_IDS,
} from "./exerciseDemos";

describe("exerciseDemos", () => {
  it("never references watermarked preview hosts or free-exercise-db URLs", () => {
    const src = readFileSync(resolve(process.cwd(), "lib/workout/exerciseDemos.ts"), "utf8");
    assert.ok(!src.includes("previews.movekit.com"), "Forbidden watermarked preview host found");
    assert.ok(!src.includes("raw.githubusercontent.com/yuhonas/free-exercise-db"), "Old free-exercise-db host found");
  });

  it("validates every mapped YouTube ID and exercise key", () => {
    const validIds = new Set(EXERCISE_LIBRARY.map((ex) => ex.id));
    for (const [exerciseId, videoId] of Object.entries(YOUTUBE_VIDEO_IDS)) {
      assert.ok(validIds.has(exerciseId), `Unknown exercise id: ${exerciseId}`);
      assert.ok(YOUTUBE_ID_RE.test(videoId), `Invalid YouTube ID for ${exerciseId}: ${videoId}`);
    }
  });

  it("builds strict youtube-nocookie embed URLs and rejects invalid IDs", () => {
    const url = buildYoutubeEmbedUrl("dQw4w9WgXcQ");
    assert.ok(url?.startsWith("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?"));
    assert.ok(url?.includes("playsinline=1"));
    assert.ok(url?.includes("rel=0"));
    assert.equal(buildYoutubeEmbedUrl("bad"), undefined);
    assert.equal(buildYoutubeEmbedUrl("dQw4w9WgXcQ?evil=1"), undefined);
  });

  it("enforces HTTPS YouTube embed allowlist for WebView navigation", () => {
    assert.equal(isAllowedYoutubeEmbedUrl("about:blank"), true);
    assert.equal(isAllowedYoutubeEmbedUrl("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?playsinline=1"), true);
    assert.equal(isAllowedYoutubeEmbedUrl("https://www.youtube.com/embed/dQw4w9WgXcQ"), true);
    assert.equal(isAllowedYoutubeEmbedUrl("http://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"), false);
    assert.equal(isAllowedYoutubeEmbedUrl("https://evil.example/embed/dQw4w9WgXcQ"), false);
    assert.equal(isAllowedYoutubeEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), false);
    assert.equal(isAllowedYoutubeEmbedUrl("javascript:alert(1)"), false);
  });

  it("returns search fallback when an exercise video has not been uploaded yet", () => {
    const demo = getExerciseDemo("custom-unmapped", "Cable Lateral Raise");
    assert.equal(demo.isRipeVideo, false);
    assert.equal(demo.embedUrl, undefined);
    assert.equal(demo.posterUrl, undefined);
    assert.ok(demo.videoUrl.startsWith("https://www.youtube.com/results?search_query="));
  });
});
