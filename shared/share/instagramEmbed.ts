/**
 * Pure Instagram public embed URL builder, Meta CDN allowlist validator, and
 * embed HTML/JSON extractor (zero Node, React, or Expo dependencies).
 */

import { canonicalizeShareUrl } from "./shareUrl";

export const IG_MAX_VIDEO_BYTES = 18 * 1024 * 1024;
export const IG_MAX_VIDEO_SECONDS = 90;
export const IG_MAX_IMAGES = 6;
export const IG_MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export type InstagramEmbedMedia = {
  kind: "video" | "images" | "caption_only" | "login_wall" | "empty";
  videoUrl?: string;
  imageUrls: string[];
  caption?: string;
};

const LOGIN_WALL_RE =
  /(?:accounts\/login|\/challenge\/|log\s+in\s+to\s+instagram|create\s+an\s+account|verify\s+you\s+are\s+human|please\s+wait\s+a\s+few\s+minutes|content\s+isn'?t\s+available|sorry,\s+this\s+page\s+isn'?t\s+available)/i;

const GENERIC_IG_META_RE =
  /create an account or log in to instagram|see instagram photos and videos|join instagram|welcome back to instagram/i;

/** Strict HTTPS allowlist for Meta/Instagram CDN media hosts (prevents SSRF). */
export function isAllowedInstagramMediaUrl(rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  return (
    host === "cdninstagram.com" ||
    host.endsWith(".cdninstagram.com") ||
    host === "fbcdn.net" ||
    host.endsWith(".fbcdn.net")
  );
}

/** True when a WebView navigation URL stays within allowed Instagram / Meta hosts. */
export function isAllowedInstagramWebHost(rawUrl: string): boolean {
  if (rawUrl === "about:blank") return true;
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  return (
    host === "instagram.com" ||
    host.endsWith(".instagram.com") ||
    host === "cdninstagram.com" ||
    host.endsWith(".cdninstagram.com") ||
    host === "fbcdn.net" ||
    host.endsWith(".fbcdn.net")
  );
}

/** Builds the public `/embed/captioned/` URL for an Instagram Reel or Post. */
export function instagramEmbedUrl(rawUrl: string): {
  canonicalUrl: string;
  canonicalId: string;
  embedUrl: string;
} | null {
  const canon = canonicalizeShareUrl(rawUrl);
  if (canon?.platform !== "instagram") return null;
  let parsed: URL;
  try {
    parsed = new URL(canon.canonicalUrl);
  } catch {
    return null;
  }
  const parts = parsed.pathname.split("/").filter(Boolean);
  const kind = parts[0];
  const code = parts[1];
  if (!kind || !code || !["reel", "p", "tv"].includes(kind) || !/^[\w-]+$/.test(code)) {
    return null;
  }
  const cleanCanonical = `https://www.instagram.com/${kind}/${code}/`;
  return {
    canonicalUrl: cleanCanonical,
    canonicalId: code,
    embedUrl: `https://www.instagram.com/${kind}/${code}/embed/captioned/`,
  };
}

/** Detects login redirects, challenges, CAPTCHAs, or deleted/private shells. */
export function isInstagramLoginWallUrl(rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  const path = url.pathname.toLowerCase();
  return (
    path.includes("/accounts/login") ||
    path.includes("/challenge") ||
    path.includes("/checkpoint")
  );
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, num: string) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    });
}

function unescapeJsonString(raw: string): string {
  try {
    return JSON.parse(`"${raw}"`) as string;
  } catch {
    return raw.replace(/\\\//g, "/").replace(/\\u0026/gi, "&").replace(/\\"/g, '"');
  }
}

/** Handles both normal `"key":"val"` and double-escaped `\"key\":\"val\"` (IG `contextJSON`). */
function extractJsonStringValues(html: string, key: string): string[] {
  const results: string[] = [];
  // Double-escaped JSON string embedded inside a JS string literal (e.g. \"video_url\":\"https:\\\/\\\/...\").
  const escRe = new RegExp(`\\\\"${key}\\\\"\\s*:\\s*\\\\"((?:\\\\\\\\.|[^"\\\\]|\\\\(?!"))*?)\\\\"`, "g");
  for (const m of html.matchAll(escRe)) {
    if (!m[1]) continue;
    const once = m[1]
      .replace(/\\\\\//g, "/")
      .replace(/\\\\u0026/gi, "&")
      .replace(/\\u0026/gi, "&")
      .replace(/\\\\/g, "\\")
      .replace(/\\\//g, "/");
    results.push(decodeHtmlEntities(unescapeJsonString(once)));
  }
  // Standard JSON string literal (e.g. "video_url":"https:\/\/...").
  const stdRe = new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\])+)"`, "g");
  for (const m of html.matchAll(stdRe)) {
    if (m[1]) results.push(decodeHtmlEntities(unescapeJsonString(m[1])));
  }
  return results;
}

function cleanCaption(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const decoded = decodeHtmlEntities(raw)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .trim();
  if (decoded.length < 10) return undefined;
  if (GENERIC_IG_META_RE.test(decoded)) return undefined;
  return decoded.slice(0, 6000);
}

function dedupeAllowedUrls(candidates: readonly string[], limit: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of candidates) {
    const cleaned = decodeHtmlEntities(raw).trim();
    if (!isAllowedInstagramMediaUrl(cleaned)) continue;
    // Ignore tiny profile avatars / static icons if path hints at profile pics.
    if (/\/t51\.2885-19\//i.test(cleaned) || /\/s150x150\//i.test(cleaned)) continue;
    if (seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Extracts public video/image URLs and caption from Instagram `/embed/captioned/`
 * HTML. Never tries to bypass login walls or challenges.
 */
export function parseInstagramEmbedHtml(html: string): InstagramEmbedMedia {
  if (!html.trim()) return { kind: "empty", imageUrls: [] };

  // Detect explicit challenge/login walls before trying to parse media.
  const hasMediaHint =
    /"video_url"\s*:|property=["']og:video["']|class=["'][^"']*EmbeddedMediaImage|class=["'][^"']*Caption["']|<video\b/i.test(
      html,
    );
  if (!hasMediaHint && LOGIN_WALL_RE.test(html)) {
    return { kind: "login_wall", imageUrls: [] };
  }

  // 1. Video URL (JSON payload first — normal or double-escaped contextJSON — then og:video meta, then <video src>).
  let videoUrl: string | undefined;
  for (const candidate of extractJsonStringValues(html, "video_url")) {
    if (isAllowedInstagramMediaUrl(candidate)) {
      videoUrl = candidate;
      break;
    }
  }
  if (!videoUrl) {
    const ogVideoMatch =
      /<meta[^>]+property=["']og:video(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i.exec(html) ??
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video(?::secure_url)?["']/i.exec(html);
    if (ogVideoMatch?.[1]) {
      const candidate = decodeHtmlEntities(ogVideoMatch[1]);
      if (isAllowedInstagramMediaUrl(candidate)) videoUrl = candidate;
    }
  }
  if (!videoUrl) {
    const videoTagMatch = /<video[^>]+src=["']([^"']+)["']/i.exec(html);
    if (videoTagMatch?.[1]) {
      const candidate = decodeHtmlEntities(videoTagMatch[1]);
      if (isAllowedInstagramMediaUrl(candidate)) videoUrl = candidate;
    }
  }

  // 2. Carousel / post image URLs.
  const imgCandidates: string[] = [...extractJsonStringValues(html, "display_url")];
  const embedImgRe = /<img[^>]+class=["'][^"']*EmbeddedMediaImage[^"']*["'][^>]+src=["']([^"']+)["']/gi;
  for (const m of html.matchAll(embedImgRe)) {
    if (m[1]) imgCandidates.push(m[1]);
  }
  const ogImgMatch =
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html) ??
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i.exec(html);
  if (ogImgMatch?.[1]) imgCandidates.push(ogImgMatch[1]);

  const imageUrls = dedupeAllowedUrls(imgCandidates, IG_MAX_IMAGES);

  // 3. Caption text (embed Caption div first, then JSON edge_media_to_caption, then og:description).
  let caption: string | undefined;
  const captionDivMatch =
    /<div[^>]+class=["'][^"']*\bCaption\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(html);
  if (captionDivMatch?.[1]) {
    caption = cleanCaption(captionDivMatch[1].replace(/<div[^>]+class=["'][^"']*CaptionComments[\s\S]*$/i, ""));
  }
  if (!caption) {
    const jsonCapMatch = /"edge_media_to_caption"\s*:\s*\{\s*"edges"\s*:\s*\[\s*\{\s*"node"\s*:\s*\{\s*"text"\s*:\s*"((?:\\.|[^"\\])+)"/.exec(
      html,
    );
    if (jsonCapMatch?.[1]) {
      caption = cleanCaption(unescapeJsonString(jsonCapMatch[1]));
    }
  }
  if (!caption) {
    const ogDescMatch =
      /<meta[^>]+(?:property|name)=["'](?:og:description|description)["'][^>]+content=["']([^"']+)["']/i.exec(html) ??
      /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:description|description)["']/i.exec(html);
    if (ogDescMatch?.[1]) caption = cleanCaption(ogDescMatch[1]);
  }

  if (videoUrl) {
    return { kind: "video", videoUrl, imageUrls, ...(caption ? { caption } : {}) };
  }
  if (imageUrls.length > 0) {
    return { kind: "images", imageUrls, ...(caption ? { caption } : {}) };
  }
  if (caption) {
    return { kind: "caption_only", imageUrls: [], caption };
  }
  if (LOGIN_WALL_RE.test(html)) {
    return { kind: "login_wall", imageUrls: [] };
  }
  return { kind: "empty", imageUrls: [] };
}
