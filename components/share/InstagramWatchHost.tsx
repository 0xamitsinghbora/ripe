import { File, Paths } from "expo-file-system";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import InstagramEmbedExtractor from "@/components/share/InstagramEmbedExtractor";
import { Toast } from "@/components/ui/Toast";
import { analyzeInstagramMedia, lookupInstagramShare } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { notifyNowIfAway } from "@/lib/notifications/notifications";
import { stashInstagramWatchResult } from "@/lib/share/instagramWatchHandoff";
import {
  enqueueInstagramWatch,
  getNextQueuedInstagramJob,
  getUnannouncedReadyJobs,
  labelForWatchResult,
  subscribeInstagramWatchJobs,
  updateInstagramWatchJob,
  type InstagramWatchJob,
} from "@/lib/share/instagramWatchJobs";
import { routeForShareIntent } from "@/lib/share/shareIntake";
import type { InstagramWatchResult } from "@/shared/api";
import {
  IG_MAX_IMAGES,
  IG_MAX_VIDEO_BYTES,
  instagramEmbedUrl,
  isAllowedInstagramMediaUrl,
  type InstagramEmbedMedia,
} from "@/shared/share/instagramEmbed";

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

/**
 * Headless background Instagram Reel/Post watcher mounted once in `app/app/_layout.tsx`.
 * Users share a link and keep moving — this component downloads, uploads, deletes
 * temp media, and pings them with a 1-tap Open toast (foreground) or local
 * notification (background) the moment it's ready.
 */
export default function InstagramWatchHost() {
  const router = useRouter();
  const busyRef = useRef(false);
  const activeJobRef = useRef<InstagramWatchJob | null>(null);
  const [embedRequest, setEmbedRequest] = useState<{ jobId: string; embedUrl: string } | null>(null);

  const openWatchResult = useCallback(
    (jobId: string, result: Extract<InstagramWatchResult, { status: "ok" }>) => {
      updateInstagramWatchJob(jobId, { announced: true });
      stashInstagramWatchResult(result);
      router.push(
        routeForShareIntent(result.kind, {
          canonicalUrl: result.canonicalUrl,
        }),
      );
    },
    [router],
  );

  const announceReady = useCallback(
    (job: InstagramWatchJob, result: Extract<InstagramWatchResult, { status: "ok" }>) => {
      const label = labelForWatchResult(result);
      const isForeground = AppState.currentState === "active";
      updateInstagramWatchJob(job.id, {
        status: "ready",
        result,
        announced: isForeground,
      });
      if (isForeground) {
        Toast.show({
          text: `${label} is ready`,
          variant: "success",
          action: {
            label: "Open",
            onPress: () => {
              openWatchResult(job.id, result);
            },
          },
        });
        return;
      }
      void notifyNowIfAway({
        title: `${label} is ready`,
        body: "Tap to review & save.",
        url: "/app/(share)/intake",
        data: { shareUrl: job.canonicalUrl },
      });
    },
    [openWatchResult],
  );

  const announceFailure = useCallback((job: InstagramWatchJob, message: string, canRetry: boolean) => {
    const isForeground = AppState.currentState === "active";
    updateInstagramWatchJob(job.id, {
      status: "failed",
      error: message,
      canRetry,
      announced: isForeground,
    });
    if (isForeground) {
      Toast.show({
        text: message,
        variant: "error",
        ...(canRetry
          ? {
              action: {
                label: "Retry",
                onPress: () => {
                  enqueueInstagramWatch({ url: job.canonicalUrl, caption: job.caption });
                },
              },
            }
          : {}),
      });
      return;
    }
    void notifyNowIfAway({
      title: "Couldn't read Instagram post",
      body: message,
      url: "/app/(share)/intake",
      data: { shareUrl: job.canonicalUrl },
    });
  }, []);

  const finishJob = useCallback(() => {
    activeJobRef.current = null;
    busyRef.current = false;
    setEmbedRequest(null);
  }, []);

  const processMedia = useCallback(
    async (job: InstagramWatchJob, media: InstagramEmbedMedia) => {
      const caption = media.caption ?? job.caption;
      if (media.kind === "login_wall") {
        announceFailure(job, "This Instagram post isn't public.", false);
        finishJob();
        return;
      }
      const tempUris: string[] = [];
      try {
        if (media.kind === "video" && media.videoUrl) {
          const stamp = Date.now().toString(36);
          const videoUri = await downloadToCache(media.videoUrl, `ripe-ig-${stamp}.mp4`);
          tempUris.push(videoUri);
          const size = new File(videoUri).size;
          if (size <= 0 || size > IG_MAX_VIDEO_BYTES) {
            announceFailure(job, "This Reel is too large to watch automatically.", false);
            return;
          }
          const res = await analyzeInstagramMedia({
            url: job.canonicalUrl,
            caption,
            mediaType: "video",
            videoUri,
          });
          if (res.status === "ok") announceReady(job, res);
          else if (res.status === "neither") announceFailure(job, res.reason, false);
          else announceFailure(job, res.reason, true);
          return;
        }
        if (media.kind === "images" && media.imageUrls.length > 0) {
          const stamp = Date.now().toString(36);
          const selected = media.imageUrls.slice(0, IG_MAX_IMAGES);
          for (let i = 0; i < selected.length; i++) {
            const uri = await downloadToCache(selected[i], `ripe-ig-${stamp}-${i}.jpg`);
            tempUris.push(uri);
          }
          const res = await analyzeInstagramMedia({
            url: job.canonicalUrl,
            caption,
            mediaType: "images",
            imageUris: tempUris,
          });
          if (res.status === "ok") announceReady(job, res);
          else if (res.status === "neither") announceFailure(job, res.reason, false);
          else announceFailure(job, res.reason, true);
          return;
        }
        if (caption && caption.trim().length >= 15) {
          const res = await analyzeInstagramMedia({
            url: job.canonicalUrl,
            caption,
            mediaType: "caption_only",
          });
          if (res.status === "ok") announceReady(job, res);
          else if (res.status === "neither") announceFailure(job, res.reason, false);
          else announceFailure(job, res.reason, true);
          return;
        }
        announceFailure(job, "Couldn't load this Instagram post right now.", true);
      } catch (err) {
        const message =
          err instanceof ApiRequestError && err.message
            ? err.message
            : "Couldn't watch this Reel right now.";
        announceFailure(job, message, true);
      } finally {
        for (const uri of tempUris) safeDelete(uri);
        finishJob();
      }
    },
    [announceFailure, announceReady, finishJob],
  );

  const drainNext = useCallback(() => {
    if (busyRef.current) return;
    const job = getNextQueuedInstagramJob();
    if (!job) return;
    busyRef.current = true;
    activeJobRef.current = job;
    updateInstagramWatchJob(job.id, { status: "watching" });

    void (async () => {
      try {
        if (job.directMedia) {
          await processMedia(job, job.directMedia);
          return;
        }
        const lookup = await lookupInstagramShare({
          url: job.canonicalUrl,
          ...(job.caption ? { caption: job.caption } : {}),
        });
        if (lookup.status === "ok") {
          announceReady(job, lookup);
          finishJob();
          return;
        }
        if (lookup.status === "neither") {
          announceFailure(job, lookup.reason, false);
          finishJob();
          return;
        }
        if (lookup.status === "needs_input") {
          announceFailure(job, lookup.reason, true);
          finishJob();
          return;
        }
        if (lookup.directMedia) {
          await processMedia(job, lookup.directMedia);
          return;
        }
        const target = instagramEmbedUrl(job.canonicalUrl);
        if (!target) {
          announceFailure(job, "Couldn't open this Instagram link.", false);
          finishJob();
          return;
        }
        setEmbedRequest({ jobId: job.id, embedUrl: target.embedUrl });
      } catch (err) {
        const message =
          err instanceof ApiRequestError && err.message
            ? err.message
            : "Couldn't watch this Reel right now.";
        announceFailure(job, message, true);
        finishJob();
      }
    })();
  }, [announceFailure, announceReady, finishJob, processMedia]);

  useEffect(() => {
    drainNext();
    const unsub = subscribeInstagramWatchJobs(drainNext);
    const appSub = AppState.addEventListener("change", (next) => {
      if (next !== "active") return;
      for (const job of getUnannouncedReadyJobs()) {
        if (!job.result) continue;
        const result = job.result;
        updateInstagramWatchJob(job.id, { announced: true });
        Toast.show({
          text: `${labelForWatchResult(result)} is ready`,
          variant: "success",
          action: {
            label: "Open",
            onPress: () => {
              openWatchResult(job.id, result);
            },
          },
        });
      }
    });
    return () => {
      unsub();
      appSub.remove();
    };
  }, [drainNext, openWatchResult]);

  if (!embedRequest) return null;
  return (
    <InstagramEmbedExtractor
      embedUrl={embedRequest.embedUrl}
      onResult={(media) => {
        const active = activeJobRef.current;
        setEmbedRequest(null);
        if (active?.id !== embedRequest.jobId) {
          finishJob();
          return;
        }
        void processMedia(active, media);
      }}
    />
  );
}
