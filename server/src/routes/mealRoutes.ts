/**
 * Meal analysis, food lookup/feedback, and photo retrieval routes.
 */
import { bodyLimit } from "hono/body-limit";
import type { Hono } from "hono";
import type { BarcodeResponse, MealAnalysis, MenuScanResponse, PhotoAnalysis, PhotoHashCheckResponse } from "../../../shared/api";
import { menuScanUserPrompt, readMenuScan } from "../ai/menuScan";
import { MENU_SCAN_SCHEMA } from "../ai/schemas";
import { foodReports, foodRequests, mealCorrections } from "../db/schema";
import { ApiError, readJson } from "../http";
import { resolveOptionalUser } from "./authAndSync";
import { getUserEntitlement } from "../services/entitlements";
import { MAX_PHOTO_BYTES } from "../services/photos";
import type { AppRouteContext } from "./routeContext";
import {
  AnalyzePhotoKeySchema,
  CorrectionSchema,
  FoodReportSchema,
  FoodRequestSchema,
  LabelSchema,
  MenuScanContextSchema,
  PhotoHashCheckSchema,
  TextSchema,
  parseJsonField,
  readPersonalField,
} from "./requestSchemas";

export function registerMealRoutes(app: Hono, ctx: AppRouteContext) {
  const {
    db,
    ai,
    foods,
    photos,
    auth,
    analytics,
    valkey,
    authRequired,
    requestIp,
    requireAuth,
    beforeAiCall,
    planLimit,
    foodRequestLimit,
    foodReportLimit,
    menuScanSystem,
    isSupportedImage,
  } = ctx;
  const deps = { authRequired };
  const MENU_SCAN_SYSTEM = menuScanSystem;
  // Concurrency bulkhead bounding in-memory multipart photo buffers per worker (ISSUE-0113).
  const MAX_CONCURRENT_UPLOADS = 8;
  let activeUploads = 0;
  async function withUploadSlot<T>(fn: () => Promise<T>): Promise<T> {
    if (activeUploads >= MAX_CONCURRENT_UPLOADS) {
      throw new ApiError("rate_limited", "Photo uploads are busy. Please retry in a moment.");
    }
    activeUploads++;
    try {
      return await fn();
    } finally {
      activeUploads--;
    }
  }

  // --- Meal analysis --------------------------------------------------------

  app.post(
    "/v1/analyze/photo",
    bodyLimit({ maxSize: MAX_PHOTO_BYTES + 64 * 1024 }),
    async (c) => {
      const user = await resolveOptionalUser(c, auth);
      if (deps.authRequired && !user) throw new ApiError("unauthorized", "Sign in required");
      return withUploadSlot(async () => {
        const form = await c.req.formData().catch(() => {
          throw new ApiError("bad_request", "Expected multipart form data");
        });
        const photo = form.get("photo");
        if (!(photo instanceof File) || !isSupportedImage(photo.type)) {
          throw new ApiError("bad_request", "Field 'photo' must be a JPEG, PNG, GIF or WebP image");
        }
        const mediaType = photo.type;
        const bytes = new Uint8Array(await photo.arrayBuffer());
        const personal = readPersonalField(form.get("personal"));
        const rawLocale = form.get("locale");
        const locale = typeof rawLocale === "string" && /^[a-z]{2}(?:-[A-Z]{2})?$/i.test(rawLocale.trim())
          ? rawLocale.trim()
          : undefined;
        const analysis = await foods.analyzePhoto({ data: bytes, mediaType }, personal, {
          locale,
          beforeModelCall: beforeAiCall(c, "/v1/analyze/photo"),
        });
        const ephemeral = c.req.query("ephemeral") === "1";
        const photoId = ephemeral ? undefined : await photos.save(bytes, mediaType, user?.id);
        return c.json<PhotoAnalysis>({ ...analysis, ...(photoId ? { photoId } : {}) });
      });
    }
  );

  /** Ripe Pro: the best picks on a restaurant menu for what's left of the day. */
  app.post(
    "/v1/analyze/menu",
    bodyLimit({ maxSize: MAX_PHOTO_BYTES + 64 * 1024 }),
    async (c) => {
      const user = await resolveOptionalUser(c, auth);
      if (!user) throw new ApiError("unauthorized", "Sign in to scan menus");
      const entitlement = await getUserEntitlement(db, valkey, user.id);
      if (!entitlement.isPaid) throw new ApiError("forbidden", "Menu scan is part of Ripe Pro.");
      return withUploadSlot(async () => {
        const form = await c.req.formData().catch(() => {
          throw new ApiError("bad_request", "Expected multipart form data");
        });
        const photo = form.get("photo");
        if (!(photo instanceof File) || !isSupportedImage(photo.type)) {
          throw new ApiError("bad_request", "Field 'photo' must be a JPEG, PNG, GIF or WebP image");
        }
        const rawContext = form.get("context");
        const parsed = MenuScanContextSchema.safeParse(parseJsonField(rawContext));
        if (!parsed.success) throw new ApiError("bad_request", "Field 'context' must be a menu scan context");
        await beforeAiCall(c, "/v1/analyze/menu")();
        const raw = await ai.json(menuScanUserPrompt(parsed.data), {
          systemInstruction: MENU_SCAN_SYSTEM,
          images: [{ data: new Uint8Array(await photo.arrayBuffer()), mediaType: photo.type }],
          schema: MENU_SCAN_SCHEMA,
          maxOutputTokens: 2048,
        });
        return c.json<MenuScanResponse>(readMenuScan(raw));
      });
    }
  );

  app.post("/v1/analyze/photo/check-hash", async (c) => {
    await requireAuth(c);
    await planLimit(requestIp(c));
    const { sha256, dHash, personal } = await readJson(c, PhotoHashCheckSchema);
    const result = await foods.checkPhotoHash({ sha256, dHash, personal });
    return c.json<PhotoHashCheckResponse>(result);
  });

  app.post("/v1/analyze/photo-key", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (deps.authRequired && !user) throw new ApiError("unauthorized", "Sign in required");
    const { photoId, personal, locale } = await readJson(c, AnalyzePhotoKeySchema);
    const stored = await photos.load(photoId, user?.id);
    if (!stored || !isSupportedImage(stored.contentType)) {
      throw new ApiError("not_found", "Uploaded photo not found");
    }
    const analysis = await foods.analyzePhoto(
      { data: new Uint8Array(stored.bytes), mediaType: stored.contentType },
      personal,
      { locale, beforeModelCall: beforeAiCall(c, "/v1/analyze/photo-key") },
    );
    return c.json<PhotoAnalysis>({ ...analysis, photoId });
  });

  app.post("/v1/analyze/text", async (c) => {
    await requireAuth(c);
    const { description, personal, allowModel } = await readJson(c, TextSchema);
    const useModel = allowModel !== false;
    return c.json<MealAnalysis>(
      await foods.analyzeText(description, personal, {
        allowModel: useModel,
        ...(useModel ? { beforeModelCall: beforeAiCall(c) } : {}),
      }),
    );
  });

  app.post("/v1/analyze/correct", async (c) => {
    const user = await requireAuth(c);
    const { items, correction, photoId } = await readJson(c, CorrectionSchema);
    const stored = photoId ? await photos.load(photoId, user?.id) : null;
    const image =
      stored && isSupportedImage(stored.contentType)
        ? { data: new Uint8Array(stored.bytes), mediaType: stored.contentType }
        : undefined;
    const { analysis, method, items: result } = await foods.analyzeCorrection(items, correction, {
      image,
      allowModel: true,
      beforeModelCall: beforeAiCall(c),
    });
    // Logged against what was recognized, to measure recognition accuracy.
    await db
      .insert(mealCorrections)
      .values({
        photoId: stored ? photoId : null,
        original: items,
        correction,
        result: result.map(({ name, grams }) => ({ name, grams })),
        method,
      })
      .catch((error: unknown) => { console.error("[corrections] log failed", error); });
    analytics?.capture(
      user?.id || c.req.header("x-posthog-distinct-id")?.trim() || "server",
      "meal_correction_submitted",
      { method, has_photo: Boolean(stored) },
    );
    return c.json<MealAnalysis>(analysis);
  });

  app.post("/v1/analyze/label", async (c) => {
    await requireAuth(c);
    const { label, personal } = await readJson(c, LabelSchema);
    return c.json<MealAnalysis>(await foods.analyzeLabel(label, personal));
  });

  // --- Foods ----------------------------------------------------------------

  app.post("/v1/foods/requests", async (c) => {
    await requireAuth(c);
    const { name, note } = await readJson(c, FoodRequestSchema);
    await foodRequestLimit(requestIp(c));
    await db.insert(foodRequests).values({ name, note: note || null });
    return c.body(null, 204);
  });

  app.post("/v1/foods/reports", async (c) => {
    await requireAuth(c);
    const { food, issue, note } = await readJson(c, FoodReportSchema);
    await foodReportLimit(requestIp(c));
    await db.insert(foodReports).values({
      foodSource: food.source,
      foodId: String(food.id),
      foodName: food.name,
      issue,
      note: note || null,
    });
    return c.body(null, 204);
  });

  app.get("/v1/foods/barcode/:code", async (c) => {
    const locale = c.req.query("locale") ?? "en-IN";
    const product = await foods.barcode(c.req.param("code"), locale);
    c.header("Cache-Control", "public, max-age=86400, stale-while-revalidate=3600");
    return c.json<BarcodeResponse>({ product });
  });


  // --- Photos ---------------------------------------------------------------

  app.get("/v1/photos/:id", async (c) => {
    const user = await requireAuth(c);
    const photo = await photos.load(c.req.param("id"), user?.id);
    if (!photo) throw new ApiError("not_found", "No such photo");
    return c.body(new Uint8Array(photo.bytes), 200, {
      "Content-Type": photo.contentType,
      "Cache-Control": "private, max-age=31536000, immutable",
    });
  });

}
