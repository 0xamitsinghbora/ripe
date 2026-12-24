/**
 * Pure URL canonicalization, social platform detection, and share-intent hints.
 * Shared across app and server (no React, RN, Expo, or Node built-ins).
 */

export type SharePlatform =
  | "youtube"
  | "youtube_shorts"
  | "instagram"
  | "tiktok"
  | "web"
  | "text";

export type ShareIntent = "recipe" | "workout";

export type ParsedShareSource = {
  platform: SharePlatform;
  /** Canonical public URL (tracking params stripped), when a valid http(s) URL exists. */
  canonicalUrl?: string;
  /** Stable identifier for cache keys (e.g. YouTube video ID, IG shortcode, TikTok ID, or normalized URL). */
  canonicalId?: string;
  /** Non-URL caption/message text bundled in the share payload. */
  bundledText?: string;
  /** Optional soft hint for pre-highlighting an intent in the chooser sheet. */
  hint?: ShareIntent;
};

const URL_RE = /https?:\/\/[^\s<>"']+/i;
const BARE_URL_RE = /^(?:www\.)?[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/i;

const TRACKING_PARAMS = new Set([
  "si",
  "igsh",
  "igshid",
  "fbclid",
  "gclid",
  "ref",
  "ref_src",
  "ref_url",
  "feature",
  "pp",
  "is_from_webapp",
  "sender_device",
]);

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

const RECIPE_HINT_RE =
  /\b(recipe|ingredients?|tbsp|tsp|cups?|katori|roti|dal|paneer|curry|salad|smoothie|oats|breakfast|lunch|dinner|meal\s*prep|cook|bake|air\s*fry|chilla|dosa|idli|poha|khichdi|biryani|sabzi|protein\s*bowl|high[\s-]?protein\s+(?:meal|snack|lunch|dinner|breakfast|wrap|pasta|rice))\b/i;

const WORKOUT_HINT_RE =
  /\b(workout|routine|exercise|sets?\s*[x×of]|reps?|superset|push\s*day|pull\s*day|leg\s*day|upper\s*body|lower\s*body|full\s*body|ppl|hiit|cardio|ab\s*circuit|glute|bicep|tricep|squat|deadlift|bench\s*press|push[\s-]?ups?|pull[\s-]?ups?|dumbbell|barbell|kettlebell|gym\s+split|warm[\s-]?up)\b/i;

/** Extracts the first http(s) URL from text, trimming trailing sentence punctuation. */
export function extractFirstUrl(text: string): string | null {
  const found = URL_RE.exec(text)?.[0];
  if (!found) return null;
  return found.replace(/[.,)!?;:]+$/, "");
}

/** Accepts either a full http(s) URL or a bare domain/path like `instagram.com/reel/abc`. */
export function normalizeInputUrl(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const full = extractFirstUrl(trimmed);
  if (full) return full;
  if (BARE_URL_RE.test(trimmed)) return `https://${trimmed}`;
  return null;
}

/** Removes tracking parameters and normalizes YouTube / Instagram / TikTok URLs. */
export function canonicalizeShareUrl(rawUrl: string): {
  platform: SharePlatform;
  canonicalUrl: string;
  canonicalId: string;
} | null {
  const candidate = normalizeInputUrl(rawUrl);
  if (!candidate) return null;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase().replace(/^www\.|^m\./, "");

  // YouTube & Shorts
  if (host === "youtu.be") {
    const id = url.pathname.split("/").find(Boolean) ?? "";
    if (YOUTUBE_ID_RE.test(id)) {
      return {
        platform: "youtube",
        canonicalUrl: `https://www.youtube.com/watch?v=${id}`,
        canonicalId: id,
      };
    }
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "shorts" && parts[1] && YOUTUBE_ID_RE.test(parts[1])) {
      return {
        platform: "youtube_shorts",
        canonicalUrl: `https://www.youtube.com/shorts/${parts[1]}`,
        canonicalId: parts[1],
      };
    }
    const v = url.searchParams.get("v") ?? "";
    if (YOUTUBE_ID_RE.test(v)) {
      return {
        platform: "youtube",
        canonicalUrl: `https://www.youtube.com/watch?v=${v}`,
        canonicalId: v,
      };
    }
    if ((parts[0] === "embed" || parts[0] === "live") && parts[1] && YOUTUBE_ID_RE.test(parts[1])) {
      return {
        platform: "youtube",
        canonicalUrl: `https://www.youtube.com/watch?v=${parts[1]}`,
        canonicalId: parts[1],
      };
    }
  }

  // Instagram Reels / Posts
  if (host === "instagram.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    const kind = parts[0];
    const code = parts[1];
    if ((kind === "reel" || kind === "reels" || kind === "p" || kind === "tv") && code && /^[\w-]+$/.test(code)) {
      const normalizedKind = kind === "reels" ? "reel" : kind;
      return {
        platform: "instagram",
        canonicalUrl: `https://www.instagram.com/${normalizedKind}/${code}/`,
        canonicalId: code,
      };
    }
    return {
      platform: "instagram",
      canonicalUrl: `https://www.instagram.com${url.pathname}`,
      canonicalId: `${host}${url.pathname}`.toLowerCase(),
    };
  }

  // TikTok
  if (host === "tiktok.com" || host === "vm.tiktok.com" || host === "vt.tiktok.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    const videoIdx = parts.indexOf("video");
    if (videoIdx >= 0 && parts[videoIdx + 1] && /^\d+$/.test(parts[videoIdx + 1])) {
      const id = parts[videoIdx + 1];
      return {
        platform: "tiktok",
        canonicalUrl: `https://www.tiktok.com${url.pathname}`,
        canonicalId: id,
      };
    }
    const cleanPath = url.pathname.replace(/\/+$/, "") || "/";
    return {
      platform: "tiktok",
      canonicalUrl: `https://${host}${cleanPath}`,
      canonicalId: `${host}${cleanPath}`.toLowerCase(),
    };
  }

  // Generic web page: strip tracking params and hash
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (key.toLowerCase().startsWith("utm_") || TRACKING_PARAMS.has(key.toLowerCase())) {
      url.searchParams.delete(key);
    }
  }
  url.searchParams.sort();
  const canonicalUrl = url.toString();
  return {
    platform: "web",
    canonicalUrl,
    canonicalId: canonicalUrl.toLowerCase(),
  };
}

/** Light keyword-only hint for pre-selecting a share action (never blocks switching). */
export function inferShareIntentHint(text: string): ShareIntent | undefined {
  const sample = text.trim();
  if (!sample) return undefined;
  const recipeHit = RECIPE_HINT_RE.test(sample);
  const workoutHit = WORKOUT_HINT_RE.test(sample);
  if (recipeHit && !workoutHit) return "recipe";
  if (workoutHit && !recipeHit) return "workout";
  if (recipeHit) return "recipe";
  return undefined;
}

/** Parses raw text from an OS share sheet or pasted input into platform, URL, text, and hint. */
export function parseSharePayload(input: { url?: string; text?: string }): ParsedShareSource {
  const rawUrl = input.url?.trim() ?? "";
  const rawText = input.text?.trim() ?? "";
  const foundUrl = (rawUrl ? normalizeInputUrl(rawUrl) : null) ?? extractFirstUrl(rawText);
  const bundledText = (foundUrl ? rawText.replace(foundUrl, "") : rawText)
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");

  if (foundUrl) {
    const canon = canonicalizeShareUrl(foundUrl);
    if (canon) {
      return {
        ...canon,
        ...(bundledText ? { bundledText } : {}),
        hint: inferShareIntentHint(`${canon.canonicalUrl} ${bundledText}`),
      };
    }
  }

  return {
    platform: "text",
    ...(bundledText ? { bundledText } : {}),
    hint: inferShareIntentHint(bundledText),
  };
}
