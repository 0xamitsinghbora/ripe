import type {
  AnalyzeCorrectionRequest,
  AnalyzePhotoKeyRequest,
  AuthProvidersResponse,
  BarcodeResponse,
  BatchPrepRequest,
  BatchPrepResponse,
  BatchPrepTimeline,
  BillingConfigResponse,
  BodyRecalibrateRequest,
  BodyRecalibrateResponse,
  CheckInNarrateRequest,
  CheckInRecalibrateRequest,
  CheckInRecalibrateResponse,
  CoachAskRequest,
  CoachAskResponse,
  MenuScanContext,
  MenuScanResponse,
  FamilyCreateRequest,
  FamilyJoinRequest,
  FamilyMemberUpdateRequest,
  FamilyPrepResponse,
  FamilyPrepUpdateRequest,
  FamilyResponse,
  FamilyStatusUpdateRequest,
  CheckInNarrateResponse,
  CreateCheckoutRequest,
  CreateCheckoutResponse,
  DeleteAccountResponse,
  MeResponse,
  MealAnalysis,
  MealPlanRequest,
  MealPlanResponse,
  MealRecipe,
  MealRecipeRequest,
  MealRecipeResponse,
  MealSwapRequest,
  MealSwapResponse,
  McpInboxAckResponse,
  McpInboxResponse,
  OAuthExchangeRequest,
  OAuthExchangeResponse,
  ParsePlanConstraintsRequest,
  ProductCheckRequest,
  ProductCheckResponse,
  ProductSwapsRequest,
  ProductSwapsResponse,
  ParsePlanConstraintsResponse,
  PresignPhotoRequest,
  PresignPhotoResponse,
  RevokeOtherSessionsResponse,
  RecipeCatalogResponse,
  RecipeCravingRequest,
  RecipeImportResponse,
  RecipeImportUrlRequest,
  RecipeRateRequest,
  RecipeRateResponse,
  InstagramWatchAnalyzeResponse,
  InstagramWatchLookupRequest,
  InstagramWatchLookupResponse,
  WorkoutImportRequest,
  WorkoutImportResponse,
  FoodRequest,
  FoodReportRequest,
  HealthResponse,
  MealFeasibilityResult,
  PersonalContext,
  PhotoAnalysis,
  ProgressPhotoKind,
  ProgressPhotosListResponse,
  ProgressPhotoSummary,
  SkinCheckInsResponse,
  SkinIngredientAnalysisResponse,
  SkinPhotoAnalysisResponse,
  SkinPhotoZone,
  PhotoHashCheckResponse,
  SyncEntitlementRequest,
  SyncEntitlementResponse,
  SyncStatePayload,
  SyncStateResponse,
  UpdateRegionResponse,
  VoiceWorkoutParseRequest,
  VoiceWorkoutParseResponse,
  WorkoutPlanRequest,
  WorkoutPlanResponse,
  WorkoutProgressionRequest,
  WorkoutProgressionResponse,
} from "@/shared/api";
import type { BarcodeProduct } from "@/shared/barcode";
import { bytesToHex } from "@/shared/math";
import type { DietPlan, DietPlanMeal, WorkoutPlan } from "@/shared/plans";
import "../auth/secureTokenStorage";
import { clearAuthSession, readAuthSession } from "../auth/sessionStore";
import { getAnalyticsCorrelationHeaders } from "../analytics";
import { clearCachedEntitlement } from "../pricing/entitlementLogic";
import { storage } from "../storage/mmkv";
import { apiConfig } from "./config";
import { ApiRequestError, parseError } from "./errors";
import { reportReachable } from "./onlineStatus";
import {
  API_CACHE_BUCKETS,
  LAST_RECALIBRATE_KEY,
  batchPrepFlightKey,
  canCacheCatalogRecipe,
  canCacheCheckInNarrative,
  canCachePlanConstraints,
  canCacheProductCheck,
  canCacheProductSwaps,
  canCacheVoiceWorkout,
  checkInNarrativeCacheKey,
  checkInRecalibrateCacheKey,
  coalesceInFlight,
  cravingRecipeCacheKey,
  importRecipeCacheKey,
  mealFeasibilityCacheKey,
  mealRecipeFlightKey,
  planConstraintsCacheKey,
  productCheckCacheKey,
  productSwapsCacheKey,
  readCachedEntry,
  textAnalysisCacheKey,
  voiceWorkoutCacheKey,
  withClientCache,
  workoutProgressionCacheKey,
} from "./responseCache";
import { timeoutSignal } from "./timeout";

/**
 * Typed calls to the Ripe API. Every function throws `ApiRequestError` on
 * failure (`offline` when the server cannot be reached) and never returns null
 * for "it didn't work", so callers decide what offline means for them.
 */

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  form?: FormData;
  timeoutMs?: number;
};

export type AttestationHeaderProvider = (
  path: string,
) => Promise<Record<string, string>> | Record<string, string>;

let attestationHeaderProvider: AttestationHeaderProvider | null = null;
let onSessionExpiredListener: (() => void) | null = null;

/** Registers a callback invoked once whenever a stored Bearer session fails with HTTP 401. */
export function setOnSessionExpired(listener: (() => void) | null): void {
  onSessionExpiredListener = listener;
}

export function notifySessionExpired(): void {
  onSessionExpiredListener?.();
}

/** Registers a native Play Integrity / Apple App Attest header provider for API & auth calls. */
export function setAttestationHeaderProvider(provider: AttestationHeaderProvider | null): void {
  attestationHeaderProvider = provider;
}

export async function getAttestationHeaders(path: string): Promise<Record<string, string>> {
  if (!attestationHeaderProvider) return {};
  try {
    return await attestationHeaderProvider(path);
  } catch {
    return {};
  }
}

export function getSyncAttestationHeaders(path: string): Record<string, string> {
  if (!attestationHeaderProvider) return {};
  try {
    const res = attestationHeaderProvider(path);
    return res instanceof Promise ? {} : res;
  } catch {
    return {};
  }
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...getAnalyticsCorrelationHeaders(),
    ...(await getAttestationHeaders(path)),
  };
  const session = readAuthSession(storage);
  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }
  let body: string | FormData | undefined;
  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  let response: Response;
  const timeout = timeoutSignal(options.timeoutMs ?? apiConfig.timeoutMs);
  try {
    response = await fetch(`${apiConfig.baseUrl}${path}`, {
      method: options.method ?? (body ? "POST" : "GET"),
      headers,
      body,
      ...(typeof document !== "undefined" ? { credentials: "include" as const } : {}),
      signal: timeout.signal,
    });
    reportReachable(true);
  } catch (error) {
    // A timeout can be a slow answer: only a request that never got through counts.
    if (!timeout.timedOut()) reportReachable(false);
    throw new ApiRequestError(
      timeout.timedOut() ? "timeout" : "offline",
      error instanceof Error ? error.message : "Network error"
    );
  } finally {
    timeout.clear();
  }

  if (!response.ok) {
    if (response.status === 401 && session?.token) {
      clearCachedEntitlement(storage);
      clearAuthSession(storage);
      notifySessionExpired();
    }
    throw await parseError(response);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

// --- Meals --------------------------------------------------------------------

export function presignPhoto(body: PresignPhotoRequest): Promise<PresignPhotoResponse> {
  return request<PresignPhotoResponse>("/v1/photos/presign", { body });
}

export function analyzePhotoByKey(body: AnalyzePhotoKeyRequest): Promise<PhotoAnalysis> {
  return request<PhotoAnalysis>("/v1/analyze/photo-key", {
    body,
    timeoutMs: apiConfig.uploadTimeoutMs,
  });
}

async function uploadToPresignedUrl(uploadUrl: string, photoUri: string): Promise<void> {
  const localRes = await fetch(photoUri);
  const blob = await localRes.blob();
  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "image/jpeg" },
    body: blob,
  });
  if (!putRes.ok) {
    throw new Error(`Presigned PUT failed (${putRes.status})`);
  }
}

async function computeFileSha256(photoUri: string): Promise<string | undefined> {
  try {
    const [{ File }, crypto] = await Promise.all([import("expo-file-system"), import("expo-crypto")]);
    const bytes = await new File(photoUri).bytes();
    if (bytes.byteLength < 1024) return undefined;
    const digest = await crypto.digest(crypto.CryptoDigestAlgorithm.SHA256, bytes);
    return bytesToHex(new Uint8Array(digest));
  } catch {
    return undefined;
  }
}

export async function analyzePhoto(
  photoUri: string,
  personal?: PersonalContext,
  locale?: string,
  bytes?: number,
  options?: { persistOnServer?: boolean },
): Promise<PhotoAnalysis> {
  const sha256 = await computeFileSha256(photoUri);
  if (sha256) {
    try {
      const precheck = await request<PhotoHashCheckResponse>("/v1/analyze/photo/check-hash", {
        body: { sha256, personal, locale },
        timeoutMs: 4_000,
      });
      if (precheck.hit) return precheck.analysis;
    } catch {
      // Pre-check is best-effort; continue to upload on network/validation miss.
    }
  }

  if (options?.persistOnServer && bytes && bytes > 0) {
    try {
      const presigned = await presignPhoto({ contentType: "image/jpeg", bytes });
      await uploadToPresignedUrl(presigned.uploadUrl, photoUri);
      return await analyzePhotoByKey({ photoId: presigned.photoId, personal, locale });
    } catch (error) {
      // Only fall back to multipart when S3 presigning/upload isn't available;
      // auth/quota/validation errors from the API should surface immediately.
      if (
        error instanceof ApiRequestError &&
        (error.code === "unauthorized" || error.code === "forbidden" || error.code === "rate_limited")
      ) {
        throw error;
      }
    }
  }
  const form = new FormData();
  // React Native's FormData takes a file descriptor object instead of a Blob.
  form.append("photo", { uri: photoUri, type: "image/jpeg", name: "meal.jpg" } as unknown as Blob);
  if (personal) form.append("personal", JSON.stringify(personal));
  if (locale) form.append("locale", locale);
  const endpoint = options?.persistOnServer ? "/v1/analyze/photo" : "/v1/analyze/photo?ephemeral=1";
  return request(endpoint, { form, timeoutMs: apiConfig.uploadTimeoutMs });
}

export function analyzeText(
  description: string,
  personal?: PersonalContext,
  options?: { allowModel?: boolean }
): Promise<MealAnalysis> {
  const body = {
    description,
    personal,
    ...(options?.allowModel === false ? { allowModel: false } : {}),
  };
  return withClientCache({
    store: storage,
    bucketKey: API_CACHE_BUCKETS.text,
    entryKey: textAnalysisCacheKey(body),
    maxEntries: 120,
    shouldCache: (res) => res.items.length > 0,
    fetcher: () => request<MealAnalysis>("/v1/analyze/text", { body }),
  });
}

export function analyzeCorrection(
  items: AnalyzeCorrectionRequest["items"],
  correction: string,
  photoId?: string
): Promise<MealAnalysis> {
  const body: AnalyzeCorrectionRequest = { items, correction, ...(photoId ? { photoId } : {}) };
  return request("/v1/analyze/correct", { body, timeoutMs: apiConfig.uploadTimeoutMs });
}

/** Reports a wrong food entry (Food details > Report a problem). */
export function reportFood(report: FoodReportRequest): Promise<void> {
  return request("/v1/foods/reports", { body: report });
}

const HEALTH_CACHE_MS = 15_000;
let cachedHealth: { value: HealthResponse; at: number } | null = null;

/** Server status: the minimum app version still allowed to run. Coalesced and briefly cached. */
export async function getHealth(): Promise<HealthResponse> {
  if (cachedHealth && Date.now() - cachedHealth.at < HEALTH_CACHE_MS) {
    return cachedHealth.value;
  }
  return coalesceInFlight(storage, "health", async () => {
    const value = await request<HealthResponse>("/health");
    cachedHealth = { value, at: Date.now() };
    return value;
  });
}

export function analyzeLabel(label: string, personal?: PersonalContext): Promise<MealAnalysis> {
  return request("/v1/analyze/label", { body: { label, personal } });
}

export async function lookupBarcode(barcode: string, locale: string): Promise<BarcodeProduct> {
  return coalesceInFlight(storage, `barcode:${barcode}:${locale}`, async () => {
    const { product } = await request<BarcodeResponse>(
      `/v1/foods/barcode/${encodeURIComponent(barcode)}?locale=${encodeURIComponent(locale)}`
    );
    return product;
  });
}

/** Tells the server about a food search couldn't find. */
export function requestFood(food: FoodRequest): Promise<void> {
  return request("/v1/foods/requests", { body: food });
}

// --- Plans --------------------------------------------------------------------

export async function suggestMealSwaps(options: MealSwapRequest): Promise<DietPlanMeal[]> {
  const { alternatives } = await request<MealSwapResponse>("/v1/plans/meal/swap", { body: options });
  return alternatives;
}

/** How to cook a plan meal; the model writes it, so allow it the plan timeout. */
export async function getMealRecipe(options: MealRecipeRequest): Promise<MealRecipe> {
  return coalesceInFlight(storage, mealRecipeFlightKey(options), async () => {
    const { recipe } = await request<MealRecipeResponse>("/v1/plans/meal/recipe", {
      body: options,
      timeoutMs: apiConfig.planTimeoutMs,
    });
    return recipe;
  });
}

/** Synthesizes repeated weekly meals into a parallel 60-90 min Sunday batch-prep timeline. */
export async function getBatchPrepTimeline(options: BatchPrepRequest): Promise<BatchPrepTimeline> {
  return coalesceInFlight(storage, batchPrepFlightKey(options), async () => {
    const { timeline } = await request<BatchPrepResponse>("/v1/plans/prep/batch", {
      body: options,
      timeoutMs: apiConfig.planTimeoutMs,
    });
    return timeline;
  });
}

export function readCachedCheckInNarrative(body: CheckInNarrateRequest): string | null {
  const cached = readCachedEntry(
    storage,
    API_CACHE_BUCKETS.checkin,
    checkInNarrativeCacheKey(body),
  ) as CheckInNarrateResponse | null;
  return cached?.narrative.trim() || null;
}

export function narrateCheckIn(body: CheckInNarrateRequest): Promise<CheckInNarrateResponse> {
  return withClientCache({
    store: storage,
    bucketKey: API_CACHE_BUCKETS.checkin,
    entryKey: checkInNarrativeCacheKey(body),
    maxEntries: 20,
    shouldCache: canCacheCheckInNarrative,
    fetcher: () => request<CheckInNarrateResponse>("/v1/nutrition/checkin/narrate", { body }),
  });
}

export function readCachedCheckInRecalibration(
  body: CheckInRecalibrateRequest,
  dayBucket: number,
): CheckInRecalibrateResponse | null {
  return readCachedEntry(
    storage,
    API_CACHE_BUCKETS.checkInEval,
    checkInRecalibrateCacheKey(body, dayBucket),
  ) as CheckInRecalibrateResponse | null;
}

export function readLastCheckInRecalibration(): CheckInRecalibrateResponse | null {
  const raw = storage.getString(LAST_RECALIBRATE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CheckInRecalibrateResponse;
  } catch {
    return null;
  }
}

export function recalibrateCheckIn(
  body: CheckInRecalibrateRequest,
  dayBucket: number,
): Promise<CheckInRecalibrateResponse> {
  return withClientCache({
    store: storage,
    bucketKey: API_CACHE_BUCKETS.checkInEval,
    entryKey: checkInRecalibrateCacheKey(body, dayBucket),
    maxEntries: 10,
    fetcher: async () => {
      const res = await request<CheckInRecalibrateResponse>("/v1/nutrition/recalibrate", { body });
      storage.set(LAST_RECALIBRATE_KEY, JSON.stringify(res));
      return res;
    },
  });
}

export function recalibrateBody(body: BodyRecalibrateRequest): Promise<BodyRecalibrateResponse> {
  return request<BodyRecalibrateResponse>("/v1/body/recalibrate", { body });
}

/** Server-authoritative product verdict + curated/AI swaps in one call. */
export function checkProduct(body: ProductCheckRequest): Promise<ProductCheckResponse> {
  return withClientCache({
    store: storage,
    bucketKey: API_CACHE_BUCKETS.productCheck,
    entryKey: productCheckCacheKey(body),
    maxEntries: 60,
    shouldCache: (res) => canCacheProductCheck(res, body.includeAiSwaps !== false),
    fetcher: () => request<ProductCheckResponse>("/v1/products/check", { body, timeoutMs: apiConfig.planTimeoutMs }),
  });
}

/** Better picks than a scanned pack; the model writes them, so allow it the plan timeout. */
export function suggestProductSwaps(body: ProductSwapsRequest): Promise<ProductSwapsResponse> {
  return withClientCache({
    store: storage,
    bucketKey: API_CACHE_BUCKETS.swaps,
    entryKey: productSwapsCacheKey(body),
    maxEntries: 60,
    shouldCache: canCacheProductSwaps,
    fetcher: () => request<ProductSwapsResponse>("/v1/products/swaps", { body, timeoutMs: apiConfig.planTimeoutMs }),
  });
}

/** One answer from the in-app coach; the model writes it, so allow it the plan timeout. */
export function askCoach(body: CoachAskRequest): Promise<CoachAskResponse> {
  return request<CoachAskResponse>("/v1/coach/ask", { body, timeoutMs: apiConfig.planTimeoutMs });
}

export function parsePlanConstraints(body: ParsePlanConstraintsRequest): Promise<ParsePlanConstraintsResponse> {
  return withClientCache({
    store: storage,
    bucketKey: API_CACHE_BUCKETS.planConstraints,
    entryKey: planConstraintsCacheKey(body),
    maxEntries: 40,
    shouldCache: canCachePlanConstraints,
    fetcher: () => request<ParsePlanConstraintsResponse>("/v1/plans/constraints/parse", { body }),
  });
}

export async function parseVoiceWorkout(body: VoiceWorkoutParseRequest): Promise<VoiceWorkoutParseResponse> {
  const result = await withClientCache({
    store: storage,
    bucketKey: API_CACHE_BUCKETS.voiceWorkout,
    entryKey: voiceWorkoutCacheKey(body),
    maxEntries: 40,
    shouldCache: canCacheVoiceWorkout,
    fetcher: () => request<VoiceWorkoutParseResponse>("/v1/workout/voice/parse", { body }),
  });
  return body.workout_date && result.workout_date !== body.workout_date
    ? { ...result, workout_date: body.workout_date }
    : result;
}

export function generateCravingRecipe(body: RecipeCravingRequest): Promise<RecipeCatalogResponse> {
  return withClientCache({
    store: storage,
    bucketKey: API_CACHE_BUCKETS.recipeCatalog,
    entryKey: cravingRecipeCacheKey(body),
    maxEntries: 40,
    shouldCache: canCacheCatalogRecipe,
    fetcher: () => request<RecipeCatalogResponse>("/v1/recipes/craving", { body, timeoutMs: apiConfig.planTimeoutMs }),
  });
}

export function importRecipeUrl(body: RecipeImportUrlRequest): Promise<RecipeCatalogResponse> {
  return withClientCache({
    store: storage,
    bucketKey: API_CACHE_BUCKETS.recipeCatalog,
    entryKey: importRecipeCacheKey(body),
    maxEntries: 40,
    shouldCache: canCacheCatalogRecipe,
    fetcher: () => request<RecipeCatalogResponse>("/v1/recipes/import-url", { body, timeoutMs: apiConfig.planTimeoutMs }),
  });
}

/** Share-aware recipe import supporting `status: "needs_input"` and YouTube URL watching. */
export function importRecipeShare(body: RecipeImportUrlRequest): Promise<RecipeImportResponse> {
  return request<RecipeImportResponse>("/v1/recipes/import-url", { body, timeoutMs: apiConfig.planTimeoutMs });
}

export function importWorkoutDebunk(body: WorkoutImportRequest): Promise<WorkoutImportResponse> {
  return request<WorkoutImportResponse>("/v1/workouts/import-debunk", { body, timeoutMs: apiConfig.planTimeoutMs });
}

export function lookupInstagramShare(
  body: InstagramWatchLookupRequest,
): Promise<InstagramWatchLookupResponse> {
  return request<InstagramWatchLookupResponse>("/v1/share/instagram/lookup", {
    body,
    timeoutMs: apiConfig.planTimeoutMs,
  });
}

export function analyzeInstagramMedia(input: {
  url: string;
  caption?: string;
  mediaType: "video" | "images" | "caption_only";
  videoUri?: string;
  imageUris?: string[];
}): Promise<InstagramWatchAnalyzeResponse> {
  const form = new FormData();
  form.append("url", input.url);
  form.append("mediaType", input.mediaType);
  if (input.caption) form.append("caption", input.caption);
  if (input.mediaType === "video" && input.videoUri) {
    form.append("video", { uri: input.videoUri, type: "video/mp4", name: "reel.mp4" } as unknown as Blob);
  } else if (input.mediaType === "images" && input.imageUris?.length) {
    input.imageUris.forEach((uri, idx) => {
      form.append("images", { uri, type: "image/jpeg", name: `slide_${idx}.jpg` } as unknown as Blob);
    });
  }
  return request<InstagramWatchAnalyzeResponse>("/v1/share/instagram/analyze", {
    form,
    timeoutMs: 130_000,
  });
}

export function rateCatalogRecipe(body: RecipeRateRequest): Promise<RecipeRateResponse> {
  return request<RecipeRateResponse>("/v1/recipes/rate", { body });
}

export async function generateMealPlan(options: MealPlanRequest): Promise<DietPlan> {
  const { plan } = await request<MealPlanResponse>("/v1/plans/meal", {
    body: options,
    timeoutMs: apiConfig.planTimeoutMs,
  });
  return plan;
}

export function readCachedMealPlanFeasibility(options: MealPlanRequest): MealFeasibilityResult | null {
  return readCachedEntry(
    storage,
    API_CACHE_BUCKETS.planFeasibility,
    mealFeasibilityCacheKey(options),
  ) as MealFeasibilityResult | null;
}

export function checkMealPlanFeasibility(options: MealPlanRequest): Promise<MealFeasibilityResult> {
  return withClientCache({
    store: storage,
    bucketKey: API_CACHE_BUCKETS.planFeasibility,
    entryKey: mealFeasibilityCacheKey(options),
    maxEntries: 20,
    fetcher: () => request<MealFeasibilityResult>("/v1/plans/meal/feasibility", { body: options }),
  });
}

export async function generateWorkoutPlan(options: WorkoutPlanRequest): Promise<WorkoutPlan> {
  const { plan } = await request<WorkoutPlanResponse>("/v1/plans/workout", {
    body: options,
    timeoutMs: apiConfig.planTimeoutMs,
  });
  return plan;
}

export function readCachedWorkoutProgression(body: WorkoutProgressionRequest): WorkoutProgressionResponse | null {
  return readCachedEntry(
    storage,
    API_CACHE_BUCKETS.workoutEval,
    workoutProgressionCacheKey(body),
  ) as WorkoutProgressionResponse | null;
}

export function evaluateWorkoutProgression(body: WorkoutProgressionRequest): Promise<WorkoutProgressionResponse> {
  return withClientCache({
    store: storage,
    bucketKey: API_CACHE_BUCKETS.workoutEval,
    entryKey: workoutProgressionCacheKey(body),
    maxEntries: 20,
    fetcher: () => request<WorkoutProgressionResponse>("/v1/workouts/progression", { body }),
  });
}

// --- Account, Billing & Sync --------------------------------------------------

export function getAuthProviders(): Promise<AuthProvidersResponse> {
  return request<AuthProvidersResponse>("/v1/auth/providers");
}

export function exchangeOAuthCode(body: OAuthExchangeRequest): Promise<OAuthExchangeResponse> {
  return request<OAuthExchangeResponse>("/v1/auth/oauth/exchange", { body });
}

export function createOAuthLinkTicket(provider: "google" | "apple"): Promise<{ ticket: string }> {
  return request<{ ticket: string }>("/v1/auth/oauth/link-ticket", { body: { provider } });
}

export function revokeOtherSessions(): Promise<RevokeOtherSessionsResponse> {
  return request<RevokeOtherSessionsResponse>("/v1/auth/sessions/revoke-others", { method: "POST" });
}

export function getMe(): Promise<MeResponse> {
  return request<MeResponse>("/v1/me");
}

// --- Menu scan ----------------------------------------------------------------

/** Ripe Pro: the best picks on a restaurant menu photo for what's left today. */
export function scanMenu(photoUri: string, context: MenuScanContext): Promise<MenuScanResponse> {
  const form = new FormData();
  form.append("photo", { uri: photoUri, type: "image/jpeg", name: "menu.jpg" } as unknown as Blob);
  form.append("context", JSON.stringify(context));
  return request<MenuScanResponse>("/v1/analyze/menu", { form, timeoutMs: apiConfig.uploadTimeoutMs });
}

// --- Family -------------------------------------------------------------------

export function getFamily(): Promise<FamilyResponse> {
  return request<FamilyResponse>("/v1/family");
}

export function createFamily(body: FamilyCreateRequest): Promise<FamilyResponse> {
  return request<FamilyResponse>("/v1/family", { body });
}

export function joinFamily(body: FamilyJoinRequest): Promise<FamilyResponse> {
  return request<FamilyResponse>("/v1/family/join", { body });
}

export function updateFamilyMe(body: FamilyMemberUpdateRequest): Promise<FamilyResponse> {
  return request<FamilyResponse>("/v1/family/me", { method: "PATCH", body });
}

export function leaveFamily(): Promise<FamilyResponse> {
  return request<FamilyResponse>("/v1/family/leave", { method: "POST" });
}

/** Head only. */
export function removeFamilyMember(userId: string): Promise<FamilyResponse> {
  return request<FamilyResponse>(`/v1/family/members/${encodeURIComponent(userId)}`, { method: "DELETE" });
}

/** Head only: the old code stops working. */
export function rotateFamilyInvite(): Promise<FamilyResponse> {
  return request<FamilyResponse>("/v1/family/invite/rotate", { method: "POST" });
}

export function putFamilyStatus(body: FamilyStatusUpdateRequest): Promise<void> {
  return request<undefined>("/v1/family/me/status", { method: "PUT", body });
}

export function putFamilyPrep(body: FamilyPrepUpdateRequest): Promise<void> {
  return request<undefined>("/v1/family/me/prep", { method: "PUT", body });
}

export function getFamilyPrep(day: string): Promise<FamilyPrepResponse> {
  return request<FamilyPrepResponse>(`/v1/family/prep?day=${encodeURIComponent(day)}`);
}

export function deleteAccount(): Promise<DeleteAccountResponse> {
  return request<DeleteAccountResponse>("/v1/me", { method: "DELETE" });
}

export function getBillingConfig(countryCode?: string): Promise<BillingConfigResponse> {
  const qs = countryCode ? `?country=${encodeURIComponent(countryCode)}` : "";
  return request<BillingConfigResponse>(`/v1/billing/config${qs}`);
}

export function createBillingCheckout(body: CreateCheckoutRequest): Promise<CreateCheckoutResponse> {
  return request<CreateCheckoutResponse>("/v1/billing/checkout", { body });
}

export function syncBillingEntitlement(body: SyncEntitlementRequest = {}): Promise<SyncEntitlementResponse> {
  return request<SyncEntitlementResponse>("/v1/billing/sync", { body });
}

export function updateUserRegion(region: string): Promise<UpdateRegionResponse> {
  return request<UpdateRegionResponse>("/v1/me/region", { body: { region } });
}

export function getSyncState(): Promise<SyncStateResponse> {
  return request<SyncStateResponse>("/v1/sync/state");
}

export function putSyncState(body: SyncStatePayload): Promise<SyncStateResponse> {
  return request<SyncStateResponse>("/v1/sync/state", { method: "PUT", body });
}

export function fetchMcpInbox(): Promise<McpInboxResponse> {
  return request<McpInboxResponse>("/v1/sync/inbox");
}

export function ackMcpInbox(ids: string[]): Promise<McpInboxAckResponse> {
  return request<McpInboxAckResponse>("/v1/sync/inbox/ack", { method: "POST", body: { ids } });
}

// --- Photos -------------------------------------------------------------------

/** An image source for a server-stored meal photo (includes Bearer token & attestation when configured). */
export function photoSource(photoId: string): { uri: string; headers?: Record<string, string> } {
  const session = readAuthSession(storage);
  const path = `/v1/photos/${photoId}`;
  const headers: Record<string, string> = {
    ...getSyncAttestationHeaders(path),
    ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
  };
  return {
    uri: `${apiConfig.baseUrl}${path}`,
    ...(Object.keys(headers).length > 0 ? { headers } : {}),
  };
}

// --- Skin Sense (Phase 2) -----------------------------------------------------

export function analyzeSkinPhoto(input: {
  photoUri: string;
  zone: SkinPhotoZone;
  currentConcerns: readonly string[];
}): Promise<SkinPhotoAnalysisResponse> {
  const form = new FormData();
  form.append("photo", { uri: input.photoUri, type: "image/jpeg", name: "skin.jpg" } as unknown as Blob);
  form.append("zone", input.zone);
  form.append("currentConcerns", JSON.stringify(input.currentConcerns));
  return request<SkinPhotoAnalysisResponse>("/v1/skin/analyze/photo", {
    form,
    timeoutMs: apiConfig.uploadTimeoutMs,
  });
}

export function analyzeSkinIngredientsPhoto(input: {
  photoUri: string;
  concerns: readonly string[];
  maternity?: boolean;
  fragranceFree?: boolean;
  routineActiveKeys?: readonly string[];
}): Promise<SkinIngredientAnalysisResponse> {
  const form = new FormData();
  form.append("photo", { uri: input.photoUri, type: "image/jpeg", name: "inci.jpg" } as unknown as Blob);
  form.append("concerns", JSON.stringify(input.concerns));
  if (input.maternity) form.append("maternity", "true");
  if (input.fragranceFree) form.append("fragranceFree", "true");
  if (input.routineActiveKeys?.length) {
    form.append("routineActiveKeys", JSON.stringify(input.routineActiveKeys));
  }
  return request<SkinIngredientAnalysisResponse>("/v1/skin/analyze/ingredients", {
    form,
    timeoutMs: apiConfig.uploadTimeoutMs,
  });
}

export function getSkinCheckIns(limit = 20): Promise<SkinCheckInsResponse> {
  return request<SkinCheckInsResponse>(`/v1/skin/check-ins?limit=${encodeURIComponent(String(limit))}`);
}

export function deleteSkinCheckIn(id: string): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`/v1/skin/check-ins/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function uploadProgressPhoto(input: {
  photoUri: string;
  kind: ProgressPhotoKind;
}): Promise<ProgressPhotoSummary> {
  const form = new FormData();
  form.append("photo", { uri: input.photoUri, type: "image/jpeg", name: "progress.jpg" } as unknown as Blob);
  form.append("kind", input.kind);
  return request<ProgressPhotoSummary>("/v1/progress-photos", {
    form,
    timeoutMs: apiConfig.uploadTimeoutMs,
  });
}

export function listProgressPhotos(kind?: ProgressPhotoKind): Promise<ProgressPhotosListResponse> {
  const qs = kind ? `?kind=${encodeURIComponent(kind)}` : "";
  return request<ProgressPhotosListResponse>(`/v1/progress-photos${qs}`);
}

export function deleteProgressPhotoRemote(id: string): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`/v1/progress-photos/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/** Private authenticated image source for persistent progress photos (skin & body). */
export function progressPhotoSource(progressPhotoId: string): {
  uri: string;
  headers?: Record<string, string>;
} {
  const session = readAuthSession(storage);
  const path = `/v1/progress-photos/${progressPhotoId}`;
  const headers: Record<string, string> = {
    ...getSyncAttestationHeaders(path),
    ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
  };
  return {
    uri: `${apiConfig.baseUrl}${path}`,
    ...(Object.keys(headers).length > 0 ? { headers } : {}),
  };
}
