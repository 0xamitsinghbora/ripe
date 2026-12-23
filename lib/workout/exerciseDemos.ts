/**
 * Short, watermark-free exercise demo videos rendered by Ripe and hosted on
 * YouTube (non-monetized, embedding enabled). Replaces third-party static
 * exercise photos completely: no watermarked preview hosts and no bundled
 * MP4s inside the app binary.
 *
 * Add an 11-character YouTube video ID to `YOUTUBE_VIDEO_IDS` as each Ripe
 * render is uploaded. Unmapped exercises cleanly fall back to a YouTube
 * search URL while still showing the offline machine guide, 3 cues, and
 * mini muscle-highlight silhouette.
 */

export const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_EMBED_BASE = "https://www.youtube-nocookie.com/embed";
const YOUTUBE_WATCH_BASE = "https://www.youtube.com/watch";
const YOUTUBE_THUMB_BASE = "https://i.ytimg.com/vi";
const YOUTUBE_SEARCH_BASE = "https://www.youtube.com/results";

const ALLOWED_EMBED_HOSTS = new Set([
  "www.youtube-nocookie.com",
  "youtube-nocookie.com",
  "www.youtube.com",
  "youtube.com",
]);

/**
 * Ripe-owned, watermark-free YouTube video IDs keyed by EXERCISE_LIBRARY id.
 * Populate as each machine/exercise render is uploaded to Ripe's YouTube channel.
 */
export const YOUTUBE_VIDEO_IDS: Readonly<Record<string, string>> = {};

export type ExerciseDemo = {
  /** Ripe-owned YouTube video ID (11 chars) when rendered & uploaded. */
  youtubeVideoId?: string;
  /** Watch URL when mapped, otherwise a YouTube search URL for proper form. */
  videoUrl: string;
  /** Privacy-enhanced inline embed URL for WebView playback when mapped. */
  embedUrl?: string;
  /** Lightweight thumbnail poster URL shown before the user taps Play. */
  posterUrl?: string;
  /** True when serving Ripe's own rendered video vs. generic search fallback. */
  isRipeVideo: boolean;
};

/** Returns a safe privacy-enhanced embed URL, or undefined if the ID is invalid. */
export function buildYoutubeEmbedUrl(videoId: string): string | undefined {
  const trimmed = videoId.trim();
  if (!YOUTUBE_ID_RE.test(trimmed)) return undefined;
  return `${YOUTUBE_EMBED_BASE}/${trimmed}?playsinline=1&rel=0&modestbranding=1&autoplay=1`;
}

/** Allowlist check used by the inline WebView's `onShouldStartLoadWithRequest`. */
export function isAllowedYoutubeEmbedUrl(rawUrl: string): boolean {
  if (rawUrl === "about:blank") return true;
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === "https:" &&
      ALLOWED_EMBED_HOSTS.has(parsed.hostname) &&
      parsed.pathname.startsWith("/embed/")
    );
  } catch {
    return false;
  }
}

export function getExerciseDemo(exerciseId: string, exerciseName: string): ExerciseDemo {
  const rawId = YOUTUBE_VIDEO_IDS[exerciseId];
  const embedUrl = rawId ? buildYoutubeEmbedUrl(rawId) : undefined;
  if (rawId && embedUrl) {
    const cleanId = rawId.trim();
    return {
      youtubeVideoId: cleanId,
      videoUrl: `${YOUTUBE_WATCH_BASE}?v=${cleanId}`,
      embedUrl,
      posterUrl: `${YOUTUBE_THUMB_BASE}/${cleanId}/hqdefault.jpg`,
      isRipeVideo: true,
    };
  }
  return {
    videoUrl: `${YOUTUBE_SEARCH_BASE}?search_query=${encodeURIComponent(
      `${exerciseName} proper form`,
    )}`,
    isRipeVideo: false,
  };
}
