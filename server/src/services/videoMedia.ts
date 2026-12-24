/**
 * Helper for passing public YouTube / YouTube Shorts URLs to Gemini
 * (`fileData.fileUri`) so Gemini watches the video directly without downloading.
 */

import type { SharePlatform } from "../../../shared/share/shareUrl";

export function youtubeWatchUrlForGemini(
  platform: SharePlatform,
  canonicalUrl?: string,
  canonicalId?: string,
): string | undefined {
  if ((platform === "youtube" || platform === "youtube_shorts") && canonicalId) {
    return `https://www.youtube.com/watch?v=${canonicalId}`;
  }
  if ((platform === "youtube" || platform === "youtube_shorts") && canonicalUrl) {
    return canonicalUrl;
  }
  return undefined;
}
