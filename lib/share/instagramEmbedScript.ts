/**
 * Injected script and strict message validator for the offscreen incognito
 * Instagram public `/embed/captioned/` WebView extractor.
 *
 * Security invariants:
 * - Zero login attempts, zero CAPTCHA solving, zero cookie export.
 * - Immediately emits `login_wall` if redirected to `/accounts/login` or challenge page.
 * - Accepts only HTTPS URLs on `*.cdninstagram.com` / `*.fbcdn.net`.
 */

import {
  IG_MAX_IMAGES,
  isAllowedInstagramMediaUrl,
  isInstagramLoginWallUrl,
  parseInstagramEmbedHtml,
  type InstagramEmbedMedia,
} from "@/shared/share/instagramEmbed";

export const IG_EMBED_EXTRACTOR_JS = `(function() {
  if (window.__ripeIgSent) return true;
  function send(payload) {
    if (window.__ripeIgSent) return;
    window.__ripeIgSent = true;
    try { window.ReactNativeWebView.postMessage(JSON.stringify(payload)); } catch (e) {}
  }
  function check() {
    var href = String(location.href || "");
    if (/\\/accounts\\/login|\\/challenge|\\/checkpoint/i.test(href)) {
      send({ type: "login_wall" });
      return true;
    }
    var videoEl = document.querySelector("video");
    var videoSrc = videoEl ? (videoEl.currentSrc || videoEl.getAttribute("src") || "") : "";
    var imgs = Array.prototype.slice.call(document.querySelectorAll("img.EmbeddedMediaImage, img"))
      .map(function(el) { return el.getAttribute("src") || ""; })
      .filter(function(u) { return /^https:\\/\\//.test(u); })
      .slice(0, 12);
    var capEl = document.querySelector(".Caption");
    var caption = capEl ? String(capEl.innerText || "").trim().slice(0, 6000) : "";
    var html = document.documentElement ? document.documentElement.outerHTML : "";
    if (videoSrc || (caption && imgs.length > 0)) {
      send({ type: "dom", href: href, videoUrl: videoSrc, imageUrls: imgs, caption: caption, html: html.slice(0, 260000) });
      return true;
    }
    if (document.readyState === "complete" && html.length > 500) {
      send({ type: "dom", href: href, videoUrl: videoSrc, imageUrls: imgs, caption: caption, html: html.slice(0, 260000) });
      return true;
    }
    return false;
  }
  var attempts = 0;
  var timer = setInterval(function() {
    attempts++;
    if (check() || attempts >= 14) {
      clearInterval(timer);
      if (!window.__ripeIgSent) {
        send({ type: "dom", href: String(location.href || ""), videoUrl: "", imageUrls: [], caption: "", html: (document.documentElement ? document.documentElement.outerHTML : "").slice(0, 260000) });
      }
    }
  }, 450);
  return true;
})();`;

/** Parses & strictly sanitizes messages posted back from the WebView extractor. */
export function parseWebViewExtractMessage(rawData: string): InstagramEmbedMedia {
  let msg: unknown;
  try {
    msg = JSON.parse(rawData);
  } catch {
    return { kind: "empty", imageUrls: [] };
  }
  if (!msg || typeof msg !== "object") {
    return { kind: "empty", imageUrls: [] };
  }
  const obj = msg as Record<string, unknown>;
  if (obj.type === "login_wall") {
    return { kind: "login_wall", imageUrls: [] };
  }
  const href = typeof obj.href === "string" ? obj.href : "";
  if (href && isInstagramLoginWallUrl(href)) {
    return { kind: "login_wall", imageUrls: [] };
  }

  const html = typeof obj.html === "string" ? obj.html : "";
  const parsed = parseInstagramEmbedHtml(html);

  const domVideo =
    typeof obj.videoUrl === "string" && isAllowedInstagramMediaUrl(obj.videoUrl)
      ? obj.videoUrl
      : undefined;
  const domImages = Array.isArray(obj.imageUrls)
    ? obj.imageUrls
        .filter((u): u is string => typeof u === "string" && isAllowedInstagramMediaUrl(u))
        .filter((u) => !/\/t51\.2885-19\//i.test(u) && !/\/s150x150\//i.test(u))
    : [];
  const domCaption =
    typeof obj.caption === "string" && obj.caption.trim().length >= 10
      ? obj.caption.trim().slice(0, 6000)
      : undefined;

  const videoUrl = domVideo ?? parsed.videoUrl;
  const mergedImages = [...new Set([...domImages, ...parsed.imageUrls])].slice(0, IG_MAX_IMAGES);
  const caption = domCaption ?? parsed.caption;

  if (videoUrl) {
    return { kind: "video", videoUrl, imageUrls: mergedImages, ...(caption ? { caption } : {}) };
  }
  if (mergedImages.length > 0) {
    return { kind: "images", imageUrls: mergedImages, ...(caption ? { caption } : {}) };
  }
  if (caption) {
    return { kind: "caption_only", imageUrls: [], caption };
  }
  if (parsed.kind === "login_wall") {
    return { kind: "login_wall", imageUrls: [] };
  }
  return { kind: "empty", imageUrls: [] };
}
