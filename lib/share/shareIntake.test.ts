import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { platformLabel, resolveShareInput, routeForShareIntent } from "./shareIntake";

describe("shareIntake", () => {
  it("routes each share intent to the right screen with canonical URL", () => {
    const source = resolveShareInput({
      text: "Check out this high protein oats recipe https://www.youtube.com/shorts/dQw4w9WgXcQ?si=abc",
    });
    assert.equal(source.platform, "youtube_shorts");
    assert.equal(source.canonicalUrl, "https://www.youtube.com/shorts/dQw4w9WgXcQ");
    assert.equal(source.hint, "recipe");

    assert.equal(routeForShareIntent("recipe", source).pathname, "/app/(mealPlan)/import");
    assert.equal(routeForShareIntent("workout", source).pathname, "/app/(workout)/import");
    assert.equal(platformLabel(source.platform), "YouTube Shorts");
  });
});
