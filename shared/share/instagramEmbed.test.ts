import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  instagramEmbedUrl,
  isAllowedInstagramMediaUrl,
  isAllowedInstagramWebHost,
  isInstagramLoginWallUrl,
  parseInstagramEmbedHtml,
} from "./instagramEmbed";

describe("instagramEmbedUrl", () => {
  it("normalizes reel, reels, p, and tv URLs to /embed/captioned/", () => {
    assert.deepEqual(
      instagramEmbedUrl("https://www.instagram.com/reels/C_abc123-/?igsh=xyz"),
      {
        canonicalUrl: "https://www.instagram.com/reel/C_abc123-/",
        canonicalId: "C_abc123-",
        embedUrl: "https://www.instagram.com/reel/C_abc123-/embed/captioned/",
      },
    );
    assert.equal(
      instagramEmbedUrl("https://m.instagram.com/p/DQ999/")?.embedUrl,
      "https://www.instagram.com/p/DQ999/embed/captioned/",
    );
  });

  it("rejects non-instagram and profile URLs", () => {
    assert.equal(instagramEmbedUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ"), null);
    assert.equal(instagramEmbedUrl("https://www.instagram.com/someuser/"), null);
    assert.equal(instagramEmbedUrl("not-a-url"), null);
  });
});

describe("CDN & host allowlists", () => {
  it("allows only HTTPS Meta CDN hosts for media downloads", () => {
    assert.equal(isAllowedInstagramMediaUrl("https://scontent.cdninstagram.com/v/reel.mp4"), true);
    assert.equal(isAllowedInstagramMediaUrl("https://instagram.fdel1-2.fna.fbcdn.net/v/pic.jpg"), true);
    assert.equal(isAllowedInstagramMediaUrl("http://scontent.cdninstagram.com/v/reel.mp4"), false);
    assert.equal(isAllowedInstagramMediaUrl("https://evil.com/cdninstagram.com/reel.mp4"), false);
    assert.equal(isAllowedInstagramMediaUrl("https://169.254.169.254/latest/meta-data/"), false);
    assert.equal(isAllowedInstagramMediaUrl("https://user:pass@scontent.cdninstagram.com/v/x.mp4"), false);
  });

  it("restricts WebView navigation to Instagram and Meta CDN hosts", () => {
    assert.equal(isAllowedInstagramWebHost("https://www.instagram.com/reel/ABC/embed/captioned/"), true);
    assert.equal(isAllowedInstagramWebHost("about:blank"), true);
    assert.equal(isAllowedInstagramWebHost("https://evil.example.com/"), false);
    assert.equal(isAllowedInstagramWebHost("javascript:alert(1)"), false);
  });

  it("detects login and challenge redirect paths", () => {
    assert.equal(isInstagramLoginWallUrl("https://www.instagram.com/accounts/login/?next=/reel/x/"), true);
    assert.equal(isInstagramLoginWallUrl("https://www.instagram.com/challenge/?next=/"), true);
    assert.equal(isInstagramLoginWallUrl("https://www.instagram.com/reel/ABC/embed/captioned/"), false);
  });
});

describe("parseInstagramEmbedHtml", () => {
  it("extracts video_url and caption from embed script JSON", () => {
    const html = `
      <script>
        window.__additionalDataLoaded({"video_url":"https:\\/\\/scontent.cdninstagram.com\\/v\\/t50.2886-16\\/demo.mp4?oh=1&amp;oe=2","display_url":"https:\\/\\/scontent.cdninstagram.com\\/v\\/t51.2885-15\\/cover.jpg"});
      </script>
      <div class="Caption">High protein paneer bhurji: 150g paneer, 1 onion, 2 tomatoes, 1 tsp ghee.</div>
    `;
    const parsed = parseInstagramEmbedHtml(html);
    assert.equal(parsed.kind, "video");
    assert.equal(parsed.videoUrl, "https://scontent.cdninstagram.com/v/t50.2886-16/demo.mp4?oh=1&oe=2");
    assert.equal(parsed.imageUrls[0], "https://scontent.cdninstagram.com/v/t51.2885-15/cover.jpg");
    assert.match(parsed.caption ?? "", /paneer bhurji/i);
  });

  it("extracts double-escaped contextJSON video_url and display_url from IG embed HTML", () => {
    const html = `
      <script>
        var ctx = "{\\"video_url\\":\\"https:\\\\\\/\\\\\\/instagram.fixc1-7.fna.fbcdn.net\\\\\\/o1\\\\\\/v\\\\\\/t2\\\\\\/demo.mp4?_nc_cat=106&amp;oe=99\\",\\"display_url\\":\\"https:\\\\\\/\\\\\\/instagram.fixc1-5.fna.fbcdn.net\\\\\\/v\\\\\\/t51.82787-15\\\\\\/cover.jpg\\"}";
      </script>
    `;
    const parsed = parseInstagramEmbedHtml(html);
    assert.equal(parsed.kind, "video");
    assert.equal(
      parsed.videoUrl,
      "https://instagram.fixc1-7.fna.fbcdn.net/o1/v/t2/demo.mp4?_nc_cat=106&oe=99",
    );
    assert.deepEqual(parsed.imageUrls, [
      "https://instagram.fixc1-5.fna.fbcdn.net/v/t51.82787-15/cover.jpg",
    ]);
  });

  it("extracts carousel images while skipping avatars and non-Meta URLs", () => {
    const html = `
      <img class="EmbeddedMediaImage" src="https://scontent.cdninstagram.com/v/t51.2885-19/avatar.jpg" />
      <img class="EmbeddedMediaImage" src="https://scontent.cdninstagram.com/v/t51.2885-15/slide1.jpg" />
      <img class="EmbeddedMediaImage" src="https://instagram.fdel1.fna.fbcdn.net/v/t51.2885-15/slide2.jpg" />
      <img class="EmbeddedMediaImage" src="https://evil.example.com/tracker.jpg" />
      <meta property="og:description" content="Leg day workout: Squat 3x10, RDL 3x10, Walking lunges 3x12" />
    `;
    const parsed = parseInstagramEmbedHtml(html);
    assert.equal(parsed.kind, "images");
    assert.deepEqual(parsed.imageUrls, [
      "https://scontent.cdninstagram.com/v/t51.2885-15/slide1.jpg",
      "https://instagram.fdel1.fna.fbcdn.net/v/t51.2885-15/slide2.jpg",
    ]);
    assert.match(parsed.caption ?? "", /Squat 3x10/);
  });

  it("detects login walls without attempting bypass", () => {
    const html = `<html><title>Login • Instagram</title><p>Log in to Instagram to continue watching.</p></html>`;
    assert.equal(parseInstagramEmbedHtml(html).kind, "login_wall");
  });

  it("classifies boilerplate Instagram og:description login shells as login_wall", () => {
    const html = `<meta property="og:description" content="Create an account or log in to Instagram - Share what you're into." />`;
    assert.equal(parseInstagramEmbedHtml(html).kind, "login_wall");
  });
});
