/**
 * Shared intake parser and route resolver for Recipe, Workout, and Video Debunk.
 * Pure TypeScript (no JSX, no React).
 */

import {
  parseSharePayload,
  type ParsedShareSource,
  type ShareIntent,
} from "@/shared/share/shareUrl";

export type ShareRouteTarget = {
  pathname: "/app/(mealPlan)/import" | "/app/(workout)/import";
  params: { url?: string; text?: string };
};

export function resolveShareInput(params: { url?: string; text?: string }): ParsedShareSource {
  return parseSharePayload(params);
}

export function routeForShareIntent(
  intent: ShareIntent,
  source: { canonicalUrl?: string; bundledText?: string },
): ShareRouteTarget {
  const params: { url?: string; text?: string } = {};
  if (source.canonicalUrl) params.url = source.canonicalUrl;
  if (source.bundledText) {
    // Preserve line breaks safely across Android Intent / expo-router query decoding.
    params.text = source.bundledText.replace(/\r?\n/g, " | ");
  }

  switch (intent) {
    case "recipe":
      return { pathname: "/app/(mealPlan)/import", params };
    case "workout":
      return { pathname: "/app/(workout)/import", params };
  }
}

export function platformLabel(platform: ParsedShareSource["platform"]): string {
  switch (platform) {
    case "youtube":
      return "YouTube";
    case "youtube_shorts":
      return "YouTube Shorts";
    case "instagram":
      return "Instagram";
    case "tiktok":
      return "TikTok";
    case "web":
      return "Web link";
    case "text":
      return "Pasted text";
  }
}
