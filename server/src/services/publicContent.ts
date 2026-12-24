/**
 * Shared SSRF-safe public URL fetcher for Recipes, Workouts, and Video Debunk.
 * Never bypasses logins, CAPTCHAs, paywalls, or anti-bot walls.
 */

import { ApiError } from "../http";
import { fetchPublicPage, parsePublicUrl, UnsafeUrlError } from "../net/publicFetch";
import type { SharePlatform } from "../../../shared/share/shareUrl";

export type FetchPublicHtml = (url: string) => Promise<string>;

export const fetchPublicHtmlDefault: FetchPublicHtml = async (url) => (await fetchPublicPage(url)).body;

const YOUTUBE_OEMBED_URL = "https://www.youtube.com/oembed";

export type FetchedPublicSnippet = {
  text: string;
  html: string;
  basis: "page_text" | "youtube_metadata" | "none";
};

export function assertPublicHttpUrl(rawUrl: string): void {
  try {
    parsePublicUrl(rawUrl);
  } catch (err) {
    if (err instanceof UnsafeUrlError) throw new ApiError("bad_request", err.message);
    throw err;
  }
}

export function extractHtmlSnippet(html: string): string {
  const title = /<title[^>]*>([^<]+)<\/title>/i.exec(html)?.[1]?.trim() ?? "";
  const metaDesc =
    /<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']+)["']/i.exec(html)?.[1]?.trim() ?? "";
  const bodyText = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, 2500);
  return [title, metaDesc, bodyText].filter(Boolean).join("\n");
}

/**
 * Fetches public snippet text for a URL without attempting to bypass walls.
 * Instagram/TikTok typically return empty/login-shell text, which callers turn
 * into a calm HTTP 200 `needs_input` response.
 */
export async function fetchPublicSnippet(
  url: string,
  platform: SharePlatform,
  fetchHtml: FetchPublicHtml = fetchPublicHtmlDefault,
): Promise<FetchedPublicSnippet> {
  assertPublicHttpUrl(url);

  if (platform === "youtube" || platform === "youtube_shorts") {
    try {
      const oembed = await fetch(`${YOUTUBE_OEMBED_URL}?url=${encodeURIComponent(url)}&format=json`, {
        signal: AbortSignal.timeout(4000),
      });
      if (oembed.ok) {
        const data = (await oembed.json()) as { title?: string; author_name?: string };
        if (data.title?.trim()) {
          const text = `${data.title.trim()}${data.author_name ? ` by ${data.author_name.trim()}` : ""}`;
          return { text, html: "", basis: "youtube_metadata" };
        }
      }
    } catch {
      // Fall through to safe HTML GET.
    }
  }

  let html: string;
  try {
    html = await fetchHtml(url);
  } catch (err) {
    if (err instanceof UnsafeUrlError) throw new ApiError("bad_request", err.message);
    return { text: "", html: "", basis: "none" };
  }

  // Detect common login-wall shells so we don't feed junk to Gemini.
  if (platform === "instagram" || platform === "tiktok") {
    const metaDesc =
      /<meta[^>]+(?:name|property)=["'](?:og:description|description)["'][^>]+content=["']([^"']+)["']/i.exec(html)?.[1]?.trim() ?? "";
    const looksLikeCaption = metaDesc.length >= 40 && !/log\s*in|create an account|see photos and videos/i.test(metaDesc);
    if (!looksLikeCaption) {
      return { text: "", html, basis: "none" };
    }
    return { text: metaDesc.slice(0, 2000), html, basis: "page_text" };
  }

  const text = extractHtmlSnippet(html);
  return {
    text,
    html,
    basis: text.length > 0 ? "page_text" : "none",
  };
}
