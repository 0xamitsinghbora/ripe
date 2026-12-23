/**
 * Skin Sense Phase 2 routes: guided photo check-in, INCI ingredient analysis
 * (deterministic text or OCR + rules), check-in timeline, and private
 * user-scoped progress photo reads.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type {
  SkinCheckInsResponse,
  SkinIngredientAnalysisResponse,
  SkinObservationBand,
  SkinObservations,
  SkinPhotoAnalysisResponse,
  SkinPhotoQuality,
  SkinPhotoZone,
} from "../../../shared/api";
import { normalizeSkinConcerns, SKIN_CONCERNS, type SkinConcern } from "../../../shared/domain";
import { analyzeIngredients } from "../../../shared/skin/ingredients";
import { sanitizeSkinObservation, SKIN_DERM_LINE } from "../../../shared/skin/skinSafety";
import { SKIN_OCR_SCHEMA, SKIN_PHOTO_SCHEMA } from "../ai/schemas";
import {
  skinOcrSystemPrompt,
  skinOcrUserPrompt,
  skinPhotoSystemPrompt,
  skinPhotoUserPrompt,
} from "../ai/skinPrompts";
import { first, one } from "../db/client";
import { skinCheckIns } from "../db/schema";
import { ApiError, readJson } from "../http";
import { MAX_PHOTO_BYTES } from "../services/photos";
import type { AppRouteContext } from "./routeContext";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_ZONES = new Set<SkinPhotoZone>(["full_face", "cheeks", "forehead", "chin", "other"]);
const VALID_QUALITY = new Set<SkinPhotoQuality>(["ok", "dark", "blurry", "no_face", "occluded"]);
const VALID_BANDS = new Set<SkinObservationBand>(["none", "mild", "moderate", "noticeable"]);

const QUALITY_HINTS: Record<Exclude<SkinPhotoQuality, "ok">, string> = {
  dark: "Try facing a window in natural daylight so your skin is evenly lit.",
  blurry: "Hold the phone steady and tap your face to focus before taking the photo.",
  no_face: "Center the face or skin area you want to check inside the frame.",
  occluded: "Remove sunglasses, masks, or heavy filters so visible skin is clear.",
};

const IngredientTextSchema = z.object({
  rawText: z.string().trim().min(1).max(4000),
  concerns: z.array(z.enum(SKIN_CONCERNS)).max(10).optional(),
  maternity: z.boolean().optional(),
  routineActiveKeys: z.array(z.string().max(48)).max(10).optional(),
});

function hasValidImageMagicBytes(bytes: Uint8Array, mime: string): boolean {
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

function asBand(value: unknown): SkinObservationBand {
  return typeof value === "string" && VALID_BANDS.has(value as SkinObservationBand)
    ? (value as SkinObservationBand)
    : "none";
}

function parseObservations(raw: unknown): SkinObservations {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    oiliness: asBand(obj.oiliness),
    dryness: asBand(obj.dryness),
    visibleBreakouts: asBand(obj.visibleBreakouts),
    redness: asBand(obj.redness),
    unevenTone: asBand(obj.unevenTone),
  };
}

function parseConcernsField(raw: unknown): SkinConcern[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    return normalizeSkinConcerns(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function registerSkinRoutes(app: Hono, ctx: AppRouteContext) {
  const { db, ai, progressPhotos: progressStore, requireAuth, beforeAiCall, isSupportedImage } = ctx;
  const PHOTO_SYSTEM = skinPhotoSystemPrompt();
  const OCR_SYSTEM = skinOcrSystemPrompt();

  app.post(
    "/v1/skin/analyze/photo",
    bodyLimit({ maxSize: MAX_PHOTO_BYTES + 64 * 1024 }),
    async (c) => {
      const user = await requireAuth(c);
      const form = await c.req.formData().catch(() => {
        throw new ApiError("bad_request", "Expected multipart form data");
      });
      const photo = form.get("photo");
      if (!(photo instanceof File) || !isSupportedImage(photo.type)) {
        throw new ApiError("bad_request", "Field 'photo' must be a JPEG, PNG, GIF or WebP image");
      }
      if (photo.size > MAX_PHOTO_BYTES) {
        throw new ApiError("bad_request", "Photo must be under 12 MB");
      }
      const bytes = new Uint8Array(await photo.arrayBuffer());
      if (!hasValidImageMagicBytes(bytes, photo.type)) {
        throw new ApiError("bad_request", "Uploaded file is not a valid image");
      }

      const rawZone = form.get("zone");
      const zone: SkinPhotoZone =
        typeof rawZone === "string" && VALID_ZONES.has(rawZone as SkinPhotoZone)
          ? (rawZone as SkinPhotoZone)
          : "full_face";
      const currentConcerns = parseConcernsField(form.get("currentConcerns"));

      await beforeAiCall(c, "/v1/skin/analyze/photo")();

      const rawReply = (await ai.json(skinPhotoUserPrompt({ zone, currentConcerns }), {
        images: [{ data: bytes, mediaType: photo.type }],
        systemInstruction: PHOTO_SYSTEM,
        schema: SKIN_PHOTO_SCHEMA,
        maxOutputTokens: 800,
        mediaResolution: "medium",
      })) as Record<string, unknown>;

      const rawQuality = rawReply.photoQuality;
      const photoQuality: SkinPhotoQuality =
        typeof rawQuality === "string" && VALID_QUALITY.has(rawQuality as SkinPhotoQuality)
          ? (rawQuality as SkinPhotoQuality)
          : "ok";

      if (photoQuality !== "ok") {
        const qualityHint =
          typeof rawReply.qualityHint === "string" && rawReply.qualityHint.trim()
            ? rawReply.qualityHint.trim().slice(0, 200)
            : QUALITY_HINTS[photoQuality];
        return c.json<SkinPhotoAnalysisResponse>({
          checkInId: null,
          progressPhotoId: null,
          photoQuality,
          qualityHint,
          observations: null,
          suggestedConcerns: [],
          summary: qualityHint,
          redFlags: [],
          escalateToDerm: false,
          disclaimer: "Visual observation only — not a medical diagnosis.",
        });
      }

      const observations = parseObservations(rawReply.observations);
      const suggestedConcerns = normalizeSkinConcerns(rawReply.suggestedConcerns).slice(0, 4);
      const rawSummary =
        typeof rawReply.summary === "string" ? rawReply.summary : "Visible skin check-in recorded.";
      const rawFlags = Array.isArray(rawReply.redFlags)
        ? rawReply.redFlags.filter((f): f is string => typeof f === "string")
        : [];
      const sanitized = sanitizeSkinObservation({ summary: rawSummary, redFlags: rawFlags });

      let checkInId: string | null = null;
      let progressPhotoId: string | null = null;

      if (user) {
        progressPhotoId = await progressStore.save({
          userId: user.id,
          kind: "skin",
          bytes,
          contentType: photo.type,
        });
        const inserted = one(
          await db
            .insert(skinCheckIns)
            .values({
              userId: user.id,
              progressPhotoId,
              zone,
              observations,
              suggestedConcerns,
              redFlags: sanitized.redFlags,
              escalateToDerm: sanitized.escalateToDerm,
              summary: sanitized.summary,
            })
            .returning({ id: skinCheckIns.id }),
        );
        checkInId = inserted.id;
      }

      return c.json<SkinPhotoAnalysisResponse>({
        checkInId,
        progressPhotoId,
        photoQuality: "ok",
        observations,
        suggestedConcerns,
        summary: sanitized.summary,
        redFlags: sanitized.redFlags,
        escalateToDerm: sanitized.escalateToDerm,
        disclaimer: sanitized.escalateToDerm ? SKIN_DERM_LINE : sanitized.disclaimer,
      });
    },
  );

  app.post(
    "/v1/skin/analyze/ingredients",
    bodyLimit({ maxSize: MAX_PHOTO_BYTES + 64 * 1024 }),
    async (c) => {
      const contentType = c.req.header("content-type") ?? "";
      if (contentType.includes("multipart/form-data")) {
        await requireAuth(c);
        const form = await c.req.formData().catch(() => {
          throw new ApiError("bad_request", "Expected multipart form data");
        });
        const photo = form.get("photo");
        if (!(photo instanceof File) || !isSupportedImage(photo.type)) {
          throw new ApiError("bad_request", "Field 'photo' must be a JPEG, PNG, GIF or WebP image");
        }
        const bytes = new Uint8Array(await photo.arrayBuffer());
        if (!hasValidImageMagicBytes(bytes, photo.type)) {
          throw new ApiError("bad_request", "Uploaded file is not a valid image");
        }
        const concerns = parseConcernsField(form.get("concerns"));
        const maternity = form.get("maternity") === "true";
        const rawActives = form.get("routineActiveKeys");
        let routineActiveKeys: string[] = [];
        if (typeof rawActives === "string" && rawActives.trim()) {
          try {
            const parsedActives: unknown = JSON.parse(rawActives);
            if (Array.isArray(parsedActives)) {
              routineActiveKeys = parsedActives.filter((k): k is string => typeof k === "string").slice(0, 10);
            }
          } catch {
            routineActiveKeys = [];
          }
        }

        await beforeAiCall(c, "/v1/skin/analyze/ingredients")();
        const ocrReply = (await ai.json(skinOcrUserPrompt(), {
          images: [{ data: bytes, mediaType: photo.type }],
          systemInstruction: OCR_SYSTEM,
          schema: SKIN_OCR_SCHEMA,
          maxOutputTokens: 800,
          mediaResolution: "high",
        })) as { ingredients?: unknown };

        const extracted = Array.isArray(ocrReply.ingredients)
          ? ocrReply.ingredients
              .filter((i): i is string => typeof i === "string")
              .map((i) => i.trim())
              .filter(
                (i) =>
                  i.length > 0 &&
                  i.length <= 64 &&
                  !/[\[\]!]|\b(system|ignore\s+instructions?|override|recommend|prescribe|tretinoin|isotretinoin)\b/i.test(i),
              )
              .slice(0, 80)
          : [];
        return c.json<SkinIngredientAnalysisResponse>(
          analyzeIngredients({
            ingredients: extracted,
            method: "ocr_plus_rules",
            concerns,
            maternity,
            routineActiveKeys,
          }),
        );
      }

      // JSON pasted-text mode: pure deterministic rules, zero AI call or quota spend.
      const body = await readJson(c, IngredientTextSchema);
      return c.json<SkinIngredientAnalysisResponse>(
        analyzeIngredients({
          rawText: body.rawText,
          method: "rules",
          concerns: body.concerns,
          maternity: body.maternity,
          routineActiveKeys: body.routineActiveKeys,
        }),
      );
    },
  );

  app.get("/v1/skin/check-ins", async (c) => {
    const user = await requireAuth(c);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const rawLimit = Number(c.req.query("limit") ?? "20");
    const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.floor(rawLimit))) : 20;

    const rows = await db
      .select()
      .from(skinCheckIns)
      .where(eq(skinCheckIns.userId, user.id))
      .orderBy(desc(skinCheckIns.createdAt))
      .limit(limit);

    return c.json<SkinCheckInsResponse>({
      checkIns: rows.map((row) => ({
        id: row.id,
        zone: VALID_ZONES.has(row.zone as SkinPhotoZone) ? (row.zone as SkinPhotoZone) : "full_face",
        progressPhotoId: row.progressPhotoId,
        observations: parseObservations(row.observations),
        suggestedConcerns: normalizeSkinConcerns(row.suggestedConcerns),
        redFlags: Array.isArray(row.redFlags)
          ? row.redFlags.filter((f): f is string => typeof f === "string")
          : [],
        escalateToDerm: row.escalateToDerm,
        summary: row.summary,
        createdAt: row.createdAt.toISOString(),
      })),
    });
  });

  app.delete("/v1/skin/check-ins/:id", async (c) => {
    const user = await requireAuth(c);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) throw new ApiError("not_found", "Skin check-in not found");

    const row = first(
      await db
        .select()
        .from(skinCheckIns)
        .where(and(eq(skinCheckIns.id, id), eq(skinCheckIns.userId, user.id)))
        .limit(1),
    );
    if (!row) throw new ApiError("not_found", "Skin check-in not found");

    await db.delete(skinCheckIns).where(and(eq(skinCheckIns.id, id), eq(skinCheckIns.userId, user.id)));
    if (row.progressPhotoId) {
      await progressStore.deleteOne(row.progressPhotoId, user.id);
    }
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
