/**
 * Private user-scoped persistent progress-photo routes (shared by skin check-ins
 * and body progress photos in `S3_PROGRESS_BUCKET` / `ripe-progress`, no 7d expiry).
 */
import { and, desc, eq } from "drizzle-orm";
import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type {
  ProgressPhotoKind,
  ProgressPhotosListResponse,
  ProgressPhotoSummary,
} from "../../../shared/api";
import { progressPhotos } from "../db/schema";
import { ApiError } from "../http";
import { MAX_PHOTO_BYTES } from "../services/photos";
import type { AppRouteContext } from "./routeContext";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function hasValidImageMagicBytes(bytes: Uint8Array, mime: string): boolean {
  if (bytes.byteLength < 12) return false;
  if (mime === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }
  if (mime === "image/gif") {
    return bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46;
  }
  if (mime === "image/webp") {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

export function registerProgressPhotoRoutes(app: Hono, ctx: AppRouteContext) {
  const { db, progressPhotos: progressStore, requireAuth, isSupportedImage } = ctx;

  app.get("/v1/progress-photos", async (c) => {
    const user = await requireAuth(c);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const rawKind = c.req.query("kind");
    const kind: ProgressPhotoKind | undefined =
      rawKind === "skin" || rawKind === "body" ? rawKind : undefined;
    const rawLimit = Number(c.req.query("limit") ?? "50");
    const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, Math.floor(rawLimit))) : 50;

    const rows = await db
      .select({
        id: progressPhotos.id,
        kind: progressPhotos.kind,
        contentType: progressPhotos.contentType,
        bytes: progressPhotos.bytes,
        createdAt: progressPhotos.createdAt,
      })
      .from(progressPhotos)
      .where(
        kind
          ? and(eq(progressPhotos.userId, user.id), eq(progressPhotos.kind, kind))
          : eq(progressPhotos.userId, user.id),
      )
      .orderBy(desc(progressPhotos.createdAt))
      .limit(limit);

    return c.json<ProgressPhotosListResponse>({
      photos: rows.map((row) => ({
        id: row.id,
        kind: row.kind === "body" ? "body" : "skin",
        contentType: row.contentType,
        bytes: row.bytes,
        createdAt: row.createdAt.toISOString(),
      })),
    });
  });

  app.post(
    "/v1/progress-photos",
    bodyLimit({ maxSize: MAX_PHOTO_BYTES + 64 * 1024 }),
    async (c) => {
      const user = await requireAuth(c);
      if (!user) throw new ApiError("unauthorized", "Sign in required");
      const form = await c.req.formData().catch(() => {
        throw new ApiError("bad_request", "Expected multipart form data");
      });
      const photo = form.get("photo");
      if (!(photo instanceof File) || !isSupportedImage(photo.type)) {
        throw new ApiError("bad_request", "Please choose a JPG, PNG, or WebP photo under 12 MB.");
      }
      if (photo.size > MAX_PHOTO_BYTES) {
        throw new ApiError("bad_request", "Please choose a JPG, PNG, or WebP photo under 12 MB.");
      }
      const bytes = new Uint8Array(await photo.arrayBuffer());
      if (!hasValidImageMagicBytes(bytes, photo.type)) {
        throw new ApiError("bad_request", "Uploaded file is not a valid image");
      }
      const rawKind = form.get("kind");
      const kind: ProgressPhotoKind = rawKind === "skin" ? "skin" : "body";
      const id = await progressStore.save({
        userId: user.id,
        kind,
        bytes,
        contentType: photo.type,
      });
      return c.json<ProgressPhotoSummary>(
        {
          id,
          kind,
          contentType: photo.type,
          bytes: bytes.byteLength,
          createdAt: new Date().toISOString(),
        },
        201,
      );
    },
  );

  app.delete("/v1/progress-photos/:id", async (c) => {
    const user = await requireAuth(c);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) throw new ApiError("not_found", "Progress photo not found");

    const deleted = await progressStore.deleteOne(id, user.id);
    if (!deleted) throw new ApiError("not_found", "Progress photo not found");
    return c.json({ deleted: true });
  });

  app.get("/v1/progress-photos/:id", async (c) => {
    const user = await requireAuth(c);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) throw new ApiError("not_found", "Progress photo not found");

    const found = await progressStore.load(id, user.id);
    if (!found) throw new ApiError("not_found", "Progress photo not found");
    return new Response(new Uint8Array(found.bytes), {
      status: 200,
      headers: {
        "Content-Type": found.contentType,
        "Cache-Control": "private, max-age=86400",
      },
    });
  });
}
