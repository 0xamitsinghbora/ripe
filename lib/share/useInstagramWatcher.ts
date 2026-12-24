/**
 * Zero-friction Instagram Reel/Post Watcher state machine.
 *
 * Flow:
 * 1. Global shortcode cache lookup (`POST /v1/share/instagram/lookup`).
 * 2. On miss: mounts offscreen incognito WebView (`InstagramEmbedExtractor`)
 *    on the user's own mobile IP (Maglev-style, avoids datacenter IP blocks).
 * 3. Downloads ephemeral public `.mp4` (<= 18 MB) or carousel images (<= 6)
 *    to `Paths.cache`, uploads to `POST /v1/share/instagram/analyze` (one
 *    Gemini call classifies recipe vs workout and extracts structured JSON),
 *    and immediately deletes local temp files in `finally`.
 * 4. Strictly aborts on login walls, challenges, CAPTCHAs, or oversized files.
 */

import { File, Paths } from "expo-file-system";
import { useCallback, useEffect, useRef, useState } from "react";
import { analyzeInstagramMedia, lookupInstagramShare } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { isAuthRequiredError } from "@/lib/auth/authHelpers";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import type { InstagramWatchResult } from "@/shared/api";
import {
  IG_MAX_IMAGES,
  IG_MAX_VIDEO_BYTES,
  instagramEmbedUrl,
  isAllowedInstagramMediaUrl,
  type InstagramEmbedMedia,
} from "@/shared/share/instagramEmbed";

export type InstagramWatcherState =
  | { status: "idle" }
  | { status: "looking_up" }
  | { status: "extracting"; embedUrl: string; publicCaption?: string }
  | { status: "downloading" }
  | { status: "watching" }
  | { status: "done"; result: Extract<InstagramWatchResult, { status: "ok" }> }
  | { status: "neither"; reason: string }
  | { status: "needs_input"; reason: string; caption?: string }
  | { status: "error"; message: string; isProGated?: boolean };

function safeDelete(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Best-effort temp cleanup.
  }
}

async function downloadToCache(url: string, filename: string): Promise<string> {
  if (!isAllowedInstagramMediaUrl(url)) {
    throw new Error("Blocked non-Meta media host");
  }
  const dest = new File(Paths.cache, filename);
  if (dest.exists) dest.delete();
  const downloaded = await File.downloadFileAsync(url, dest);
  return downloaded.uri;
}

export function useInstagramWatcher(input: {
  canonicalUrl?: string;
  initialCaption?: string;
  enabled: boolean;
}) {
  const { canonicalUrl, initialCaption, enabled } = input;
  const [state, setState] = useState<InstagramWatcherState>({ status: "idle" });
  const [retryKey, setRetryKey] = useState(0);
  const startedRef = useRef<string | null>(null);
  const cancelledRef = useRef(false);
  const isCancelled = () => cancelledRef.current;
  const publicCaptionRef = useRef<string | undefined>(initialCaption);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    setState({ status: "idle" });
  }, []);

  const retry = useCallback(() => {
    startedRef.current = null;
    cancelledRef.current = false;
    setRetryKey((k) => k + 1);
  }, []);

  const submitCaptionFallback = useCallback(
    async (captionText: string) => {
      if (!canonicalUrl) return;
      cancelledRef.current = false;
      setState({ status: "watching" });
      try {
        const res = await analyzeInstagramMedia({
          url: canonicalUrl,
          caption: captionText,
          mediaType: "caption_only",
        });
        if (isCancelled()) return;
        if (res.status === "ok") setState({ status: "done", result: res });
        else if (res.status === "neither") setState({ status: "neither", reason: res.reason });
        else setState({ status: "needs_input", reason: res.reason, caption: captionText });
      } catch (err) {
        if (isCancelled()) return;
        setState(toErrorState(err));
      }
    },
    [canonicalUrl],
  );

  const handleEmbedResultRef = useRef<((embed: InstagramEmbedMedia) => Promise<void>) | null>(null);

  useEffect(() => {
    if (!enabled || !canonicalUrl) return;
    if (startedRef.current === canonicalUrl) return;
    const target = instagramEmbedUrl(canonicalUrl);
    if (!target) return;

    startedRef.current = canonicalUrl;
    cancelledRef.current = false;
    publicCaptionRef.current = initialCaption;
    setState({ status: "looking_up" });

    void (async () => {
      try {
        const res = await lookupInstagramShare({
          url: target.canonicalUrl,
          ...(initialCaption ? { caption: initialCaption } : {}),
        });
        if (isCancelled()) return;
        if (res.status === "ok") {
          setState({ status: "done", result: res });
          return;
        }
        if (res.status === "neither") {
          setState({ status: "neither", reason: res.reason });
          return;
        }
        if (res.status === "needs_input") {
          setState({ status: "needs_input", reason: res.reason, caption: initialCaption });
          return;
        }
        publicCaptionRef.current = res.publicCaption ?? initialCaption;
        // Fast path: server's honest RipeNutritionBot embed check already returned Meta CDN media — skip WebView!
        if (res.directMedia && handleEmbedResultRef.current) {
          await handleEmbedResultRef.current(res.directMedia);
          return;
        }
        setState({
          status: "extracting",
          embedUrl: target.embedUrl,
          publicCaption: publicCaptionRef.current,
        });
      } catch (err) {
        if (isCancelled()) return;
        setState(toErrorState(err));
      }
    })();
  }, [enabled, canonicalUrl, initialCaption, retryKey]);

  const handleEmbedResult = useCallback(
    async (embed: InstagramEmbedMedia) => {
      if (cancelledRef.current || !canonicalUrl) return;
      const caption = embed.caption ?? publicCaptionRef.current;
      publicCaptionRef.current = caption;

      if (embed.kind === "login_wall") {
        setState({
          status: "needs_input",
          reason: "This Instagram post isn't public, so Ripe can't watch it.",
          caption,
        });
        return;
      }

      if (embed.kind === "empty") {
        if (caption && caption.trim().length >= 15) {
          await submitCaptionFallback(caption);
          return;
        }
        setState({
          status: "needs_input",
          reason: "Couldn't load this Instagram post right now. Try sharing it again.",
          caption,
        });
        return;
      }

      const tempUris: string[] = [];
      try {
        if (embed.kind === "video" && embed.videoUrl) {
          setState({ status: "downloading" });
          const stamp = Date.now().toString(36);
          const videoUri = await downloadToCache(embed.videoUrl, `ripe-ig-${stamp}.mp4`);
          tempUris.push(videoUri);
          const fileInfo = new File(videoUri);
          const size = fileInfo.size;
          if (size <= 0 || size > IG_MAX_VIDEO_BYTES) {
            if (caption && caption.trim().length >= 15) {
              await submitCaptionFallback(caption);
              return;
            }
            setState({
              status: "needs_input",
              reason: "This Reel is too large to watch automatically.",
              caption,
            });
            return;
          }
          if (isCancelled()) return;
          setState({ status: "watching" });
          const res = await analyzeInstagramMedia({
            url: canonicalUrl,
            caption,
            mediaType: "video",
            videoUri,
          });
          if (isCancelled()) return;
          if (res.status === "ok") setState({ status: "done", result: res });
          else if (res.status === "neither") setState({ status: "neither", reason: res.reason });
          else setState({ status: "needs_input", reason: res.reason, caption });
          return;
        }

        if (embed.kind === "images" && embed.imageUrls.length > 0) {
          setState({ status: "downloading" });
          const stamp = Date.now().toString(36);
          const selected = embed.imageUrls.slice(0, IG_MAX_IMAGES);
          for (let i = 0; i < selected.length; i++) {
            const uri = await downloadToCache(selected[i], `ripe-ig-${stamp}-${i}.jpg`);
            tempUris.push(uri);
          }
          if (isCancelled()) return;
          setState({ status: "watching" });
          const res = await analyzeInstagramMedia({
            url: canonicalUrl,
            caption,
            mediaType: "images",
            imageUris: tempUris,
          });
          if (isCancelled()) return;
          if (res.status === "ok") setState({ status: "done", result: res });
          else if (res.status === "neither") setState({ status: "neither", reason: res.reason });
          else setState({ status: "needs_input", reason: res.reason, caption });
          return;
        }

        if (caption && caption.trim().length >= 15) {
          await submitCaptionFallback(caption);
          return;
        }

        setState({
          status: "needs_input",
          reason: "Couldn't read media from this post. Try sharing it again.",
          caption,
        });
      } catch (err) {
        if (isCancelled()) return;
        // If downloading media failed but we recovered a public caption, try caption analysis once.
        if (caption && caption.trim().length >= 15 && !(err instanceof ApiRequestError)) {
          await submitCaptionFallback(caption);
          return;
        }
        setState(toErrorState(err));
      } finally {
        for (const uri of tempUris) safeDelete(uri);
      }
    },
    [canonicalUrl, submitCaptionFallback],
  );

  handleEmbedResultRef.current = handleEmbedResult;

  return { state, cancel, retry, handleEmbedResult };
}

function toErrorState(error: unknown): InstagramWatcherState {
  if (isAuthRequiredError(error)) {
    openAuthSheet({ reason: "Sign in to watch Instagram Reels." });
    return { status: "error", message: "Sign in to watch Instagram Reels." };
  }
  if (getPaywallGateReason(error)) {
    const message =
      error instanceof ApiRequestError && error.message
        ? error.message
        : "Watching uncached Reels uses Ripe Pro.";
    return { status: "error", message, isProGated: true };
  }
  const message =
    error instanceof ApiRequestError && error.message
      ? error.message
      : "Couldn't watch this Reel right now. Try again in a moment.";
  return { status: "error", message };
}
