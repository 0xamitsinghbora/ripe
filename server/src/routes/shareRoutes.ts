/**
 * Instagram Reel & Post Watcher HTTP routes.
 * - POST /v1/share/instagram/lookup  (cache check + optional public embed pre-check; zero AI cost)
 * - POST /v1/share/instagram/analyze (ephemeral media upload -> single Gemini call -> immediate cleanup)
 */

import { writeFile, unlink } from "node:fs/promises";
import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type {
  InstagramWatchAnalyzeResponse,
  InstagramWatchLookupResponse,
} from "../../../shared/api";
import {
  IG_MAX_IMAGE_BYTES,
  IG_MAX_IMAGES,
  IG_MAX_VIDEO_BYTES,
  IG_MAX_VIDEO_SECONDS,
} from "../../../shared/share/instagramEmbed";
import type { ModelImage } from "../ai/model";
import { ApiError, readJson } from "../http";
import { getUserEntitlement } from "../services/entitlements";
import {
  detectImageMediaType,
  igTempFilePath,
  isValidMp4Header,
} from "../services/instagramWatch";
import { resolveOptionalUser } from "./authAndSync";
import { InstagramLookupSchema } from "./requestSchemas";
import type { AppRouteContext } from "./routeContext";

const MAX_CONCURRENT_VIDEO_UPLOADS = 3;
const ANALYZE_BODY_LIMIT = 20 * 1024 * 1024;

export function registerShareRoutes(app: Hono, ctx: AppRouteContext) {
  const {
    db,
    auth,
    valkey,
    instagramWatch,
    requestIp,
    requireAuth,
    beforeAiCall,
    planLimit,
  } = ctx;

  let activeVideoUploads = 0;
  async function withVideoSlot<T>(fn: () => Promise<T>): Promise<T> {
    if (activeVideoUploads >= MAX_CONCURRENT_VIDEO_UPLOADS) {
      throw new ApiError("rate_limited", "Reel watcher is busy right now. Try again in a moment.");
    }
    activeVideoUploads++;
    try {
      return await fn();
    } finally {
      activeVideoUploads--;
    }
  }

  const rateKey = async (c: Parameters<typeof requestIp>[0]) => {
    const user = await resolveOptionalUser(c, auth);
    return user ? `user:${user.id}` : `ip:${requestIp(c)}`;
  };

  app.post("/v1/share/instagram/lookup", async (c) => {
    await requireAuth(c);
    await planLimit(await rateKey(c));
    const body = await readJson(c, InstagramLookupSchema);
    const result = await instagramWatch.lookup(body);
    return c.json<InstagramWatchLookupResponse>(result);
  });

  app.post(
    "/v1/share/instagram/analyze",
    bodyLimit({
      maxSize: ANALYZE_BODY_LIMIT,
      onError: () => {
        throw new ApiError("bad_request", "Uploaded Reel exceeds the 20 MB limit.");
      },
    }),
    async (c) => {
      const user = await requireAuth(c);
      await planLimit(await rateKey(c));
      const entitlement = user ? await getUserEntitlement(db, valkey, user.id) : null;
      const allowModel = !(user && !entitlement?.isPaid);

      const form = await c.req.formData().catch(() => {
        throw new ApiError("bad_request", "Expected multipart form data.");
      });
      const urlEntry = form.get("url");
      const url = typeof urlEntry === "string" ? urlEntry.trim() : "";
      if (!url || url.length > 2048) {
        throw new ApiError("bad_request", "Provide a valid Instagram Reel or Post link.");
      }
      const captionRaw = form.get("caption");
      const caption = typeof captionRaw === "string" ? captionRaw.trim().slice(0, 6000) : undefined;

      const mediaTypeEntry = form.get("mediaType");
      const mediaTypeRaw = typeof mediaTypeEntry === "string" ? mediaTypeEntry : "caption_only";
      const mediaType: "video" | "images" | "caption_only" =
        mediaTypeRaw === "video" || mediaTypeRaw === "images" ? mediaTypeRaw : "caption_only";

      const durationRaw = form.get("durationSeconds");
      if (typeof durationRaw === "string" && durationRaw.trim()) {
        const duration = Number(durationRaw);
        if (!Number.isFinite(duration) || duration < 0 || duration > IG_MAX_VIDEO_SECONDS) {
          throw new ApiError("bad_request", `Reel must be ${IG_MAX_VIDEO_SECONDS} seconds or shorter.`);
        }
      }

      return withVideoSlot(async () => {
        let tempVideoPath: string | undefined;
        try {
          let images: ModelImage[] | undefined;

          if (mediaType === "video") {
            const videoEntry = form.get("video");
            if (!(videoEntry instanceof File)) {
              throw new ApiError("bad_request", "Missing video file.");
            }
            if (videoEntry.size <= 0 || videoEntry.size > IG_MAX_VIDEO_BYTES) {
              throw new ApiError("bad_request", "Reel video must be 18 MB or smaller.");
            }
            const bytes = new Uint8Array(await videoEntry.arrayBuffer());
            if (!isValidMp4Header(bytes)) {
              throw new ApiError("bad_request", "Unsupported video format; expected MP4.");
            }
            tempVideoPath = igTempFilePath(".mp4");
            await writeFile(tempVideoPath, bytes);
          } else if (mediaType === "images") {
            const entries = form.getAll("images");
            const files = entries.filter((item): item is File => item instanceof File);
            if (files.length === 0 || files.length > IG_MAX_IMAGES) {
              throw new ApiError("bad_request", `Upload between 1 and ${IG_MAX_IMAGES} images.`);
            }
            images = [];
            for (const file of files) {
              if (file.size <= 0 || file.size > IG_MAX_IMAGE_BYTES) {
                throw new ApiError("bad_request", "Each image must be 2 MB or smaller.");
              }
              const bytes = new Uint8Array(await file.arrayBuffer());
              const detected = detectImageMediaType(bytes);
              if (!detected) {
                throw new ApiError("bad_request", "Unsupported image format.");
              }
              images.push({ data: bytes, mediaType: detected });
            }
          }

          const result = await instagramWatch.analyze({
            url,
            caption,
            mediaType,
            videoFilePath: tempVideoPath,
            images,
            allowModel,
            beforeModelCall: beforeAiCall(c),
          });
          return c.json<InstagramWatchAnalyzeResponse>(result);
        } finally {
          if (tempVideoPath) {
            await unlink(tempVideoPath).catch(() => undefined);
          }
        }
      });
    },
  );
}
